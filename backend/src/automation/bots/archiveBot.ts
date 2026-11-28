import { getDatabase } from '../../db/database';
import { recordAuditLog } from '../../middleware/audit.middleware';
import { publishLiveEvent } from '../../services/live-events.service';
import { AutomationBotModule } from '../engine/types';

export const archiveBot: AutomationBotModule = {
  type: 'ARCHIVE',
  async execute({ job, log }) {
    if (!job.request_id) throw new Error('Archive Bot requires a request id');
    const db = getDatabase();
    const request = db.prepare('SELECT status FROM document_requests WHERE request_id = ?').get(job.request_id) as any;
    if (!request) throw new Error('Request was not found');
    if (!['READY', 'CLOSED'].includes(request.status)) throw new Error('Only completed requests can be archived');

    const tx = db.transaction(() => {
      db.prepare("UPDATE document_requests SET status = 'CLOSED', updated_at = datetime('now') WHERE request_id = ?").run(job.request_id);
      db.prepare(`
        UPDATE documents SET status = 'archived', updated_at = datetime('now')
        WHERE document_id IN (SELECT document_id FROM request_documents WHERE request_id = ?)
          AND status = 'active'
      `).run(job.request_id);
    });
    tx();
    recordAuditLog(null, 'REQUEST_ARCHIVED', 'DOCUMENT_REQUEST', job.request_id, null, 'IU-DWAS Worker');
    publishLiveEvent('request:changed', { resource: 'document_request', id: job.request_id });
    log('Request metadata archived while preserving approval and audit history');
    return { status: 'CLOSED' };
  },
};
