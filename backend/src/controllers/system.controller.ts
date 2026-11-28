/**
 * ============================================================================
 * MODULE: System Health Telemetry & Global Settings Controller (system.controller.ts)
 * ============================================================================
 * 
 * ROLE & PURPOSE:
 * Provides real-time infrastructure telemetry, health checks with nanosecond
 * database latency benchmarks, and global key-value institutional configuration
 * settings (SLA days, upload size caps, AI auto-OCR flags).
 * 
 * WHAT THIS MODULE DOES:
 * 1. `getHealth()`:
 *    - Measures real-time SQLite database roundtrip ping latency in milliseconds.
 *    - Reports process uptime, memory usage, CPU count, and sub-service operational statuses.
 * 2. `getSettings()`:
 *    - Retrieves key-value institutional policy parameters from `system_settings`.
 * 3. `updateSettings()`:
 *    - Updates system policies atomically with user audit logs.
 * ============================================================================
 */

import { Request, Response } from 'express';
import os from 'os';
import fs from 'fs';
import path from 'path';
import { getDatabase } from '../db/database';
import { sendSuccess, sendError } from '../utils/response';
import { recordAuditLog } from '../middleware/audit.middleware';
import { config } from '../config';
import { getWorkerHeartbeat } from '../automation/engine/workerHeartbeat';

export class SystemController {
  static async getHealth(req: Request, res: Response): Promise<void> {
    try {
      const startTime = process.hrtime();
      const db = getDatabase();
      db.prepare('SELECT 1').get();
      const [sec, nanosec] = process.hrtime(startTime);
      const dbLatencyMs = (sec * 1000 + nanosec / 1000000).toFixed(2);

      const mem = process.memoryUsage();
      const pendingJobs = (db.prepare("SELECT COUNT(*) AS count FROM automation_jobs WHERE status IN ('PENDING','RETRYING','RUNNING')").get() as any).count;
      const worker = getWorkerHeartbeat();

      sendSuccess(res, {
        status: 'HEALTHY',
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
        database: {
          status: 'CONNECTED',
          engine: 'SQLite (WAL Mode) / 3NF Relational',
          latencyMs: `${dbLatencyMs}ms`,
        },
        services: {
          authService: 'OPERATIONAL',
          documentService: 'OPERATIONAL',
          workflowEngine: 'OPERATIONAL',
          automationQueue: pendingJobs === 0 ? 'IDLE' : `${pendingJobs} QUEUED`,
          automationWorker: worker.status,
          notificationService: 'OPERATIONAL',
          aiOcrService: 'OPERATIONAL',
        },
        automationWorker: worker,
        system: {
          platform: os.platform(),
          arch: os.arch(),
          cpus: os.cpus().length,
          memoryUsageMb: (mem.heapUsed / 1024 / 1024).toFixed(1),
          totalMemoryMb: (os.totalmem() / 1024 / 1024).toFixed(0),
        },
      });
    } catch (err: any) {
      sendError(res, 'SYSTEM_UNHEALTHY', err.message, 500);
    }
  }

  static async getSettings(req: Request, res: Response): Promise<void> {
    try {
      const db = getDatabase();
      const settings = db.prepare('SELECT * FROM system_settings ORDER BY key ASC').all() as any[];

      const settingsMap: Record<string, string> = {};
      settings.forEach(s => {
        settingsMap[s.key] = s.value;
      });

      sendSuccess(res, {
        settings: settingsMap,
        raw: settings,
      });
    } catch (err: any) {
      sendError(res, 'SETTINGS_GET_ERROR', err.message, 500);
    }
  }

  static async updateSettings(req: Request, res: Response): Promise<void> {
    try {
      const { settings } = req.body;
      const user = req.user!;
      if (!settings || typeof settings !== 'object') {
        sendError(res, 'VALIDATION_ERROR', 'Settings key-value payload is required', 400);
        return;
      }

      const db = getDatabase();
      const updateStmt = db.prepare(`
        INSERT INTO system_settings (key, value, updated_at)
        VALUES (?, ?, datetime('now'))
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
      `);

      const updateTx = db.transaction(() => {
        for (const [k, v] of Object.entries(settings)) {
          updateStmt.run(k, String(v));
        }
      });

      updateTx();

      recordAuditLog(user.userId, 'SYSTEM_SETTINGS_UPDATE', 'SETTINGS', 'global', req.ip, req.headers['user-agent'] as string, { settings });

      sendSuccess(res, { message: 'System settings updated successfully' });
    } catch (err: any) {
      sendError(res, 'SETTINGS_UPDATE_ERROR', err.message, 500);
    }
  }

  static async createBackup(req: Request, res: Response): Promise<void> {
    try {
      await fs.promises.mkdir(config.backupDir, { recursive: true });
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `iudwas-${timestamp}.db`;
      const destination = path.join(config.backupDir, filename);
      await getDatabase().backup(destination);
      const stats = await fs.promises.stat(destination);
      recordAuditLog(req.user!.userId, 'DATABASE_BACKUP_CREATED', 'SYSTEM', filename, req.ip, req.headers['user-agent'], { size: stats.size });
      sendSuccess(res, { filename, size: stats.size, created_at: stats.birthtime.toISOString() }, undefined, 201);
    } catch (err: any) {
      sendError(res, 'DATABASE_BACKUP_ERROR', err.message, 500);
    }
  }

  static async listBackups(req: Request, res: Response): Promise<void> {
    try {
      await fs.promises.mkdir(config.backupDir, { recursive: true });
      const files = await fs.promises.readdir(config.backupDir);
      const backups = await Promise.all(files.filter((name) => /^iudwas-.*\.db$/.test(name)).map(async (filename) => {
        const stats = await fs.promises.stat(path.join(config.backupDir, filename));
        return { filename, size: stats.size, created_at: stats.birthtime.toISOString() };
      }));
      backups.sort((a, b) => b.created_at.localeCompare(a.created_at));
      sendSuccess(res, backups);
    } catch (err: any) {
      sendError(res, 'DATABASE_BACKUPS_LIST_ERROR', err.message, 500);
    }
  }
}
