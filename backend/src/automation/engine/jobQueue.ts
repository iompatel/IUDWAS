import { v4 as uuidv4 } from 'uuid';
import { getDatabase } from '../../db/database';
import { publishLiveEvent } from '../../services/live-events.service';
import { BotType } from '../../types';
import { AutomationJobRecord, EnqueueInput } from './types';

export const DEFAULT_BOTS: Array<{ type: BotType; name: string; description: string; active: number }> = [
  { type: 'DOCUMENT_INTAKE', name: 'Document Intake Bot', description: 'Hashes files and extracts real PDF/image text.', active: 1 },
  { type: 'DOCUMENT_VERIFICATION', name: 'Document Verification Bot', description: 'Compares extracted fields with student records and applies the configured approval path.', active: 1 },
  { type: 'CERTIFICATE_GENERATION', name: 'Certificate Generation Bot', description: 'Creates approved PDF certificates with QR verification.', active: 1 },
  { type: 'NOTIFICATION', name: 'Notification Bot', description: 'Persists workflow notifications and delivery history.', active: 1 },
  { type: 'ARCHIVE', name: 'Archive Bot', description: 'Closes approved requests while preserving their audit history.', active: 1 },
  { type: 'LEGACY_SYNC', name: 'Legacy Sync Bot', description: 'Optional Playwright integration for authorized external systems.', active: 0 },
];

export function ensureDefaultBots(): void {
  const db = getDatabase();
  const insert = db.prepare(`
    INSERT OR IGNORE INTO automation_bots
      (bot_id, bot_name, bot_type, description, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, datetime('now'), datetime('now'))
  `);
  const tx = db.transaction(() => {
    for (const bot of DEFAULT_BOTS) insert.run(uuidv4(), bot.name, bot.type, bot.description, bot.active);
  });
  tx();
}

export function enqueueAutomationJob(input: EnqueueInput): string {
  ensureDefaultBots();
  const db = getDatabase();
  const bot = db.prepare('SELECT bot_id, is_active FROM automation_bots WHERE bot_type = ?').get(input.botType) as any;
  if (!bot) throw new Error(`Automation bot ${input.botType} is not registered`);
  if (!bot.is_active) throw new Error(`Automation bot ${input.botType} is disabled`);

  const existing = db.prepare('SELECT job_id FROM automation_jobs WHERE idempotency_key = ?').get(input.idempotencyKey) as any;
  if (existing) return existing.job_id;

  const jobId = uuidv4();
  db.prepare(`
    INSERT INTO automation_jobs (
      job_id, bot_id, request_id, document_id, status, priority, attempts,
      max_attempts, idempotency_key, payload, scheduled_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 'PENDING', ?, 0, ?, ?, ?, datetime('now'), datetime('now'), datetime('now'))
  `).run(
    jobId,
    bot.bot_id,
    input.requestId || null,
    input.documentId || null,
    input.priority ?? 5,
    input.maxAttempts ?? 3,
    input.idempotencyKey,
    JSON.stringify(input.payload || {})
  );

  publishLiveEvent('automation:changed', { resource: 'automation_job', id: jobId });
  return jobId;
}

/**
 * Releases a job back to the queue without consuming an attempt. Used when a
 * bot is waiting for an upstream job (for example, document verification
 * waiting for every intake job to finish).
 */
export function deferJob(jobId: string, delaySeconds: number): void {
  const db = getDatabase();
  const delay = Math.max(1, Math.ceil(delaySeconds));
  db.prepare(`
    UPDATE automation_jobs
    SET status = 'PENDING',
        attempts = CASE WHEN attempts > 0 THEN attempts - 1 ELSE 0 END,
        started_at = NULL,
        completed_at = NULL,
        last_error = NULL,
        scheduled_at = datetime('now', ?),
        updated_at = datetime('now')
    WHERE job_id = ? AND status = 'RUNNING'
  `).run(`+${delay} seconds`, jobId);
  publishLiveEvent('automation:changed', { resource: 'automation_job', id: jobId });
}

export function recoverAbandonedJobs(timeoutMinutes = 10): number {
  const db = getDatabase();
  const result = db.prepare(`
    UPDATE automation_jobs
    SET status = CASE WHEN attempts < max_attempts THEN 'RETRYING' ELSE 'FAILED' END,
        last_error = 'Worker lease expired before completion',
        scheduled_at = datetime('now'), updated_at = datetime('now')
    WHERE status = 'RUNNING'
      AND started_at IS NOT NULL
      AND datetime(started_at) < datetime('now', ?)
  `).run(`-${Math.max(1, timeoutMinutes)} minutes`);
  return result.changes;
}

export function claimNextJob(): AutomationJobRecord | null {
  const db = getDatabase();
  const claim = db.transaction(() => {
    const job = db.prepare(`
      SELECT j.*, b.bot_type, b.bot_name
      FROM automation_jobs j
      JOIN automation_bots b ON b.bot_id = j.bot_id
      WHERE j.status IN ('PENDING', 'RETRYING')
        AND datetime(j.scheduled_at) <= datetime('now')
        AND b.is_active = 1
      ORDER BY j.priority ASC, j.created_at ASC
      LIMIT 1
    `).get() as AutomationJobRecord | undefined;
    if (!job) return null;

    const claimed = db.prepare(`
      UPDATE automation_jobs
      SET status = 'RUNNING', attempts = attempts + 1, started_at = datetime('now'),
          last_error = NULL, updated_at = datetime('now')
      WHERE job_id = ? AND status IN ('PENDING', 'RETRYING')
    `).run(job.job_id);
    if (claimed.changes !== 1) return null;
    return { ...job, status: 'RUNNING', attempts: job.attempts + 1 };
  });
  return claim.immediate() as AutomationJobRecord | null;
}
