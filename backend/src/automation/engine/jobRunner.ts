import { v4 as uuidv4 } from 'uuid';
import { getDatabase } from '../../db/database';
import { recordAuditLog } from '../../middleware/audit.middleware';
import { publishLiveEvent } from '../../services/live-events.service';
import { logger } from '../../utils/logger';
import { getBotModule } from './botRegistry';
import { claimNextJob, deferJob, enqueueAutomationJob } from './jobQueue';
import { JobDeferredError } from './types';

export async function processNextJob(): Promise<boolean> {
  const job = claimNextJob();
  if (!job) return false;

  const db = getDatabase();
  const runId = uuidv4();
  const started = Date.now();
  const logs: string[] = [];
  const log = (message: string) => {
    const line = `${new Date().toISOString()} ${message}`;
    logs.push(line);
    logger.info(`[RPA ${job.job_id}] ${message}`);
  };
  db.prepare(`
    INSERT INTO bot_runs (run_id, job_id, execution_status, start_time, logs)
    VALUES (?, ?, 'RUNNING', datetime('now'), '[]')
  `).run(runId, job.job_id);

  try {
    const bot = getBotModule(job.bot_type);
    let payload: Record<string, any> = {};
    try { payload = job.payload ? JSON.parse(job.payload) : {}; } catch { payload = {}; }
    log(`Starting ${job.bot_name} (attempt ${job.attempts}/${job.max_attempts})`);
    const result = await bot.execute({ job, payload, log, enqueue: enqueueAutomationJob });
    const duration = Date.now() - started;

    const complete = db.transaction(() => {
      db.prepare(`
        UPDATE automation_jobs
        SET status = 'COMPLETED', completed_at = datetime('now'), updated_at = datetime('now')
        WHERE job_id = ?
      `).run(job.job_id);
      db.prepare(`
        UPDATE bot_runs
        SET execution_status = 'SUCCESS', end_time = datetime('now'),
            execution_duration_ms = ?, logs = ?
        WHERE run_id = ?
      `).run(duration, JSON.stringify([...logs, JSON.stringify(result || {})]), runId);
    });
    complete();
    recordAuditLog(null, 'AUTOMATION_JOB_COMPLETED', 'AUTOMATION_JOB', job.job_id, null, 'IU-DWAS Worker', {
      botType: job.bot_type, durationMs: duration,
    });
  } catch (error: any) {
    const duration = Date.now() - started;

    if (error instanceof JobDeferredError) {
      const reason = String(error.message || 'Job deferred').slice(0, 1000);
      log(`Deferred: ${reason}`);
      deferJob(job.job_id, error.delaySeconds);
      db.prepare(`
        UPDATE bot_runs
        SET execution_status = 'SUCCESS', end_time = datetime('now'),
            execution_duration_ms = ?, logs = ?
        WHERE run_id = ?
      `).run(duration, JSON.stringify([...logs, JSON.stringify({ deferred: true, reason, delaySeconds: error.delaySeconds })]), runId);
      publishLiveEvent('automation:changed', { resource: 'automation_job', id: job.job_id });
      return true;
    }

    const errorMessage = String(error?.message || 'Unknown automation failure').slice(0, 1000);
    log(`Failed: ${errorMessage}`);
    const shouldRetry = job.attempts < job.max_attempts;
    const delaySeconds = Math.min(300, 5 * 2 ** Math.max(0, job.attempts - 1));
    const fail = db.transaction(() => {
      db.prepare(`
        UPDATE automation_jobs
        SET status = ?, last_error = ?, completed_at = CASE WHEN ? = 0 THEN datetime('now') ELSE NULL END,
            scheduled_at = datetime('now', ?), updated_at = datetime('now')
        WHERE job_id = ?
      `).run(shouldRetry ? 'RETRYING' : 'FAILED', errorMessage, shouldRetry ? 1 : 0, `+${delaySeconds} seconds`, job.job_id);
      db.prepare(`
        UPDATE bot_runs
        SET execution_status = 'FAILED', end_time = datetime('now'), error_message = ?,
            execution_duration_ms = ?, logs = ?
        WHERE run_id = ?
      `).run(errorMessage, duration, JSON.stringify(logs), runId);
      if (!shouldRetry && job.request_id && ['DOCUMENT_INTAKE', 'DOCUMENT_VERIFICATION', 'CERTIFICATE_GENERATION'].includes(job.bot_type)) {
        db.prepare(`
          UPDATE document_requests SET status = 'FAILED', updated_at = datetime('now') WHERE request_id = ?
        `).run(job.request_id);
        db.prepare(`
          INSERT INTO approval_history (history_id, request_id, actor_id, action, stage, remarks, created_at)
          VALUES (lower(hex(randomblob(16))), ?, NULL, 'AUTOMATION_FAILED', NULL, ?, datetime('now'))
        `).run(job.request_id, `${job.bot_name}: ${errorMessage}`);
      }
    });
    fail();
    if (!shouldRetry && job.request_id && ['DOCUMENT_INTAKE', 'DOCUMENT_VERIFICATION', 'CERTIFICATE_GENERATION'].includes(job.bot_type)) {
      const request = db.prepare('SELECT requester_id, request_number FROM document_requests WHERE request_id = ?').get(job.request_id) as any;
      if (request) {
        enqueueAutomationJob({
          botType: 'NOTIFICATION', requestId: job.request_id, priority: 1,
          idempotencyKey: `notify:automation-failed:${job.job_id}`,
          payload: {
            userId: request.requester_id,
            title: 'Application Processing Needs Attention',
            message: `${request.request_number} encountered a processing failure. An administrator can safely retry the automation job.`,
            priority: 'URGENT', relatedResourceType: 'document_request', relatedResourceId: job.request_id,
          },
        });
      }
    }
    recordAuditLog(null, 'AUTOMATION_JOB_FAILED', 'AUTOMATION_JOB', job.job_id, null, 'IU-DWAS Worker', {
      botType: job.bot_type, attempt: job.attempts, willRetry: shouldRetry, error: errorMessage,
    });
  }

  publishLiveEvent('automation:changed', { resource: 'automation_job', id: job.job_id });
  return true;
}

export async function drainAvailableJobs(maxJobs = 25): Promise<number> {
  let processed = 0;
  while (processed < maxJobs && (await processNextJob())) processed += 1;
  return processed;
}
