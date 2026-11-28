import { getDatabase } from '../../db/database';
import { config } from '../../config';

const HEARTBEAT_KEY = 'automation_worker_heartbeat';

export interface WorkerHeartbeat {
  status: 'ONLINE' | 'STALE' | 'OFFLINE';
  lastSeenAt: string | null;
  ageSeconds: number | null;
  workerId: string | null;
}

/**
 * Persists a lightweight worker heartbeat in `system_settings` so the API can
 * distinguish "no jobs queued" from "the worker process is not running".
 */
export function recordWorkerHeartbeat(workerId = 'standalone-worker'): void {
  const db = getDatabase();
  const value = JSON.stringify({ workerId, lastSeenAt: new Date().toISOString() });
  db.prepare(`
    INSERT INTO system_settings (key, value, description, updated_at)
    VALUES (?, ?, 'Last automation worker heartbeat', datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
  `).run(HEARTBEAT_KEY, value);
}

export function getWorkerHeartbeat(staleAfterMs = config.workerHeartbeatStaleMs): WorkerHeartbeat {
  const db = getDatabase();
  const row = db.prepare('SELECT value FROM system_settings WHERE key = ?').get(HEARTBEAT_KEY) as any;
  if (!row) return { status: 'OFFLINE', lastSeenAt: null, ageSeconds: null, workerId: null };
  try {
    const parsed = JSON.parse(row.value);
    const seen = new Date(parsed.lastSeenAt);
    if (Number.isNaN(seen.getTime())) return { status: 'OFFLINE', lastSeenAt: null, ageSeconds: null, workerId: null };
    const ageSeconds = Math.max(0, Math.floor((Date.now() - seen.getTime()) / 1000));
    if (ageSeconds * 1000 > Math.max(staleAfterMs * 3, 60_000)) {
      return { status: 'OFFLINE', lastSeenAt: parsed.lastSeenAt, ageSeconds, workerId: parsed.workerId || null };
    }
    return {
      status: ageSeconds * 1000 > staleAfterMs ? 'STALE' : 'ONLINE',
      lastSeenAt: parsed.lastSeenAt,
      ageSeconds,
      workerId: parsed.workerId || null,
    };
  } catch {
    return { status: 'OFFLINE', lastSeenAt: null, ageSeconds: null, workerId: null };
  }
}
