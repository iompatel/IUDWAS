import crypto from 'crypto';
import { Request, Response } from 'express';
import { getDatabase } from '../db/database';
import { enqueueAutomationJob, ensureDefaultBots, recoverAbandonedJobs } from '../automation/engine/jobQueue';
import { getWorkerHeartbeat } from '../automation/engine/workerHeartbeat';
import { recordAuditLog } from '../middleware/audit.middleware';
import { publishLiveEvent } from '../services/live-events.service';
import { BotType } from '../types';
import { sendError, sendSuccess } from '../utils/response';

export class AutomationController {
  static dashboard(req: Request, res: Response): void {
    try {
      ensureDefaultBots();
      const db = getDatabase();
      const jobCounts = db.prepare('SELECT status, COUNT(*) AS count FROM automation_jobs GROUP BY status').all();
      const botCounts = db.prepare(`
        SELECT b.bot_id, b.bot_name, b.bot_type, b.is_active,
               COUNT(j.job_id) AS total_jobs,
               SUM(CASE WHEN j.status = 'COMPLETED' THEN 1 ELSE 0 END) AS completed_jobs,
               SUM(CASE WHEN j.status = 'FAILED' THEN 1 ELSE 0 END) AS failed_jobs,
               ROUND(AVG(CASE WHEN br.execution_duration_ms IS NOT NULL THEN br.execution_duration_ms END)) AS avg_duration_ms
        FROM automation_bots b
        LEFT JOIN automation_jobs j ON j.bot_id = b.bot_id
        LEFT JOIN bot_runs br ON br.job_id = j.job_id
        GROUP BY b.bot_id ORDER BY b.bot_name
      `).all().map((row: any) => ({ ...row, is_active: Boolean(row.is_active) }));
      const recent = db.prepare(`
        SELECT j.*, b.bot_name, b.bot_type, r.request_number
        FROM automation_jobs j JOIN automation_bots b ON b.bot_id = j.bot_id
        LEFT JOIN document_requests r ON r.request_id = j.request_id
        ORDER BY j.created_at DESC LIMIT 10
      `).all();
      sendSuccess(res, { worker: getWorkerHeartbeat(), job_counts: jobCounts, bots: botCounts, recent_jobs: recent });
    } catch (error: any) {
      sendError(res, 'AUTOMATION_DASHBOARD_ERROR', error.message, 500);
    }
  }

  static listBots(req: Request, res: Response): void {
    try {
      ensureDefaultBots();
      const rows = getDatabase().prepare(`
        SELECT b.*,
          (SELECT COUNT(*) FROM automation_jobs j WHERE j.bot_id = b.bot_id) AS total_jobs,
          (SELECT COUNT(*) FROM automation_jobs j WHERE j.bot_id = b.bot_id AND j.status = 'RUNNING') AS running_jobs
        FROM automation_bots b ORDER BY b.created_at
      `).all().map((row: any) => ({ ...row, is_active: Boolean(row.is_active) }));
      sendSuccess(res, rows);
    } catch (error: any) {
      sendError(res, 'BOTS_LIST_ERROR', error.message, 500);
    }
  }

  static updateBot(req: Request, res: Response): void {
    try {
      const db = getDatabase();
      const bot = db.prepare('SELECT * FROM automation_bots WHERE bot_id = ?').get(req.params.id) as any;
      if (!bot) { sendError(res, 'BOT_NOT_FOUND', 'Automation bot was not found', 404); return; }
      db.prepare(`
        UPDATE automation_bots SET bot_name = COALESCE(?, bot_name), description = COALESCE(?, description),
          is_active = COALESCE(?, is_active), updated_at = datetime('now') WHERE bot_id = ?
      `).run(req.body.bot_name ?? null, req.body.description ?? null,
        req.body.is_active === undefined ? null : req.body.is_active ? 1 : 0, bot.bot_id);
      recordAuditLog(req.user!.userId, 'AUTOMATION_BOT_UPDATED', 'AUTOMATION_BOT', bot.bot_id, req.ip, req.headers['user-agent'], req.body);
      publishLiveEvent('automation:changed', { resource: 'automation_bot', id: bot.bot_id, actor_user_id: req.user!.userId });
      const updated = db.prepare('SELECT * FROM automation_bots WHERE bot_id = ?').get(bot.bot_id) as any;
      sendSuccess(res, { ...updated, is_active: Boolean(updated.is_active) });
    } catch (error: any) {
      sendError(res, 'BOT_UPDATE_ERROR', error.message, 400);
    }
  }

  static runBot(req: Request, res: Response): void {
    try {
      const db = getDatabase();
      const bot = db.prepare('SELECT * FROM automation_bots WHERE bot_id = ?').get(req.params.id) as any;
      if (!bot) { sendError(res, 'BOT_NOT_FOUND', 'Automation bot was not found', 404); return; }
      if (!bot.is_active) { sendError(res, 'BOT_DISABLED', 'Enable this bot before creating a job', 400); return; }
      const jobId = enqueueAutomationJob({
        botType: bot.bot_type as BotType,
        requestId: req.body.request_id,
        documentId: req.body.document_id,
        payload: bot.bot_type === 'LEGACY_SYNC' ? { ...req.body.payload, approvedBy: req.user!.userId } : req.body.payload,
        priority: req.body.priority,
        idempotencyKey: `manual:${bot.bot_type}:${req.body.request_id || req.body.document_id || 'system'}:${crypto.randomUUID()}`,
      });
      recordAuditLog(req.user!.userId, 'AUTOMATION_JOB_MANUAL_RUN', 'AUTOMATION_JOB', jobId, req.ip, req.headers['user-agent'], { botType: bot.bot_type });
      sendSuccess(res, { job_id: jobId, message: 'Automation job queued for the background worker' }, undefined, 202);
    } catch (error: any) {
      sendError(res, 'BOT_RUN_ERROR', error.message, 400);
    }
  }

  static listJobs(req: Request, res: Response): void {
    try {
      const db = getDatabase();
      const page = Number(req.query.page || 1);
      const limit = Number(req.query.limit || 20);
      const offset = (page - 1) * limit;
      const conditions: string[] = ['1=1'];
      const params: any[] = [];
      if (req.query.status) { conditions.push('j.status = ?'); params.push(req.query.status); }
      if (req.query.bot_type) { conditions.push('b.bot_type = ?'); params.push(req.query.bot_type); }
      const where = conditions.join(' AND ');
      const total = (db.prepare(`SELECT COUNT(*) AS count FROM automation_jobs j JOIN automation_bots b ON b.bot_id = j.bot_id WHERE ${where}`).get(...params) as any).count;
      const rows = db.prepare(`
        SELECT j.*, b.bot_name, b.bot_type, r.request_number, d.title AS document_title,
          (SELECT COUNT(*) FROM bot_runs br WHERE br.job_id = j.job_id) AS run_count
        FROM automation_jobs j JOIN automation_bots b ON b.bot_id = j.bot_id
        LEFT JOIN document_requests r ON r.request_id = j.request_id
        LEFT JOIN documents d ON d.document_id = j.document_id
        WHERE ${where} ORDER BY j.created_at DESC LIMIT ? OFFSET ?
      `).all(...params, limit, offset);
      sendSuccess(res, rows, { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) });
    } catch (error: any) {
      sendError(res, 'AUTOMATION_JOBS_ERROR', error.message, 500);
    }
  }

  static getJob(req: Request, res: Response): void {
    try {
      const db = getDatabase();
      const job = db.prepare(`
        SELECT j.*, b.bot_name, b.bot_type, r.request_number, d.title AS document_title
        FROM automation_jobs j JOIN automation_bots b ON b.bot_id = j.bot_id
        LEFT JOIN document_requests r ON r.request_id = j.request_id
        LEFT JOIN documents d ON d.document_id = j.document_id WHERE j.job_id = ?
      `).get(req.params.id) as any;
      if (!job) { sendError(res, 'JOB_NOT_FOUND', 'Automation job was not found', 404); return; }
      job.runs = db.prepare('SELECT * FROM bot_runs WHERE job_id = ? ORDER BY start_time DESC').all(job.job_id).map((run: any) => {
        try { return { ...run, logs: run.logs ? JSON.parse(run.logs) : [] }; } catch { return { ...run, logs: [] }; }
      });
      try { job.payload = job.payload ? JSON.parse(job.payload) : {}; } catch { job.payload = {}; }
      sendSuccess(res, job);
    } catch (error: any) {
      sendError(res, 'AUTOMATION_JOB_ERROR', error.message, 500);
    }
  }

  static retryJob(req: Request, res: Response): void {
    try {
      const db = getDatabase();
      const job = db.prepare('SELECT * FROM automation_jobs WHERE job_id = ?').get(req.params.id) as any;
      if (!job) { sendError(res, 'JOB_NOT_FOUND', 'Automation job was not found', 404); return; }
      if (!['FAILED', 'CANCELLED'].includes(job.status)) {
        sendError(res, 'JOB_NOT_RETRYABLE', 'Only failed or cancelled jobs can be retried manually', 400); return;
      }
      db.prepare(`
        UPDATE automation_jobs SET status = 'RETRYING', attempts = 0, started_at = NULL, completed_at = NULL,
          scheduled_at = datetime('now'), last_error = NULL, updated_at = datetime('now') WHERE job_id = ?
      `).run(job.job_id);
      recordAuditLog(req.user!.userId, 'AUTOMATION_JOB_RETRIED', 'AUTOMATION_JOB', job.job_id, req.ip, req.headers['user-agent']);
      publishLiveEvent('automation:changed', { resource: 'automation_job', id: job.job_id, actor_user_id: req.user!.userId });
      sendSuccess(res, { job_id: job.job_id, status: 'RETRYING' });
    } catch (error: any) {
      sendError(res, 'JOB_RETRY_ERROR', error.message, 500);
    }
  }

  static listRuns(req: Request, res: Response): void {
    try {
      const rows = getDatabase().prepare(`
        SELECT br.*, b.bot_name, b.bot_type, j.request_id, j.document_id
        FROM bot_runs br JOIN automation_jobs j ON j.job_id = br.job_id
        JOIN automation_bots b ON b.bot_id = j.bot_id
        ORDER BY br.start_time DESC LIMIT 100
      `).all();
      sendSuccess(res, rows);
    } catch (error: any) {
      sendError(res, 'BOT_RUNS_ERROR', error.message, 500);
    }
  }

  static recover(req: Request, res: Response): void {
    try {
      const count = recoverAbandonedJobs();
      recordAuditLog(req.user!.userId, 'AUTOMATION_RECOVERY_RUN', 'SYSTEM', null, req.ip, req.headers['user-agent'], { recoveredJobs: count });
      sendSuccess(res, { recovered_jobs: count });
    } catch (error: any) {
      sendError(res, 'AUTOMATION_RECOVERY_ERROR', error.message, 500);
    }
  }
}
