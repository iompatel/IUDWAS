import { getDatabase } from '../../db/database';
import { recordAuditLog } from '../../middleware/audit.middleware';
import { generateCertificate } from '../../services/certificate.service';
import { publishLiveEvent } from '../../services/live-events.service';
import { AutomationBotModule } from '../engine/types';

export const certificateGenerationBot: AutomationBotModule = {
  type: 'CERTIFICATE_GENERATION',
  async execute({ job, log, enqueue }) {
    if (!job.request_id) throw new Error('Certificate Generation Bot requires a request id');
    const db = getDatabase();
    const request = db.prepare('SELECT * FROM document_requests WHERE request_id = ?').get(job.request_id) as any;
    if (!request) throw new Error('Approved request was not found');
    if (!['APPROVED', 'GENERATING', 'FAILED'].includes(request.status)) throw new Error('Request has not completed the configured approval checks');

    db.prepare("UPDATE document_requests SET status = 'GENERATING', current_stage = 'CERTIFICATE', updated_at = datetime('now') WHERE request_id = ?")
      .run(request.request_id);
    log('Rendering official PDF and QR verification code');
    const generated = await generateCertificate(request.request_id, null);

    const tx = db.transaction(() => {
      db.prepare(`
        UPDATE document_requests
        SET status = 'READY', current_stage = 'COMPLETED', completed_at = datetime('now'), updated_at = datetime('now')
        WHERE request_id = ?
      `).run(request.request_id);
      db.prepare(`
        UPDATE workflow_instances
        SET status = 'COMPLETED', current_stage = 'COMPLETED', completed_at = datetime('now'), updated_at = datetime('now')
        WHERE request_id = ?
      `).run(request.request_id);
      db.prepare(`
        INSERT INTO approval_history (history_id, request_id, actor_id, action, stage, remarks, created_at)
        VALUES (lower(hex(randomblob(16))), ?, NULL, 'CERTIFICATE_GENERATED', 'CERTIFICATE', ?, datetime('now'))
      `).run(request.request_id, `Generated ${generated.document_number}`);
    });
    tx();

    enqueue({
      botType: 'NOTIFICATION', requestId: request.request_id,
      idempotencyKey: `notify:certificate-ready:${request.request_id}:${generated.generated_id}`,
      payload: {
        userId: request.requester_id,
        title: 'Certificate Ready to Download',
        message: `${request.request_number} is complete. Your verified certificate ${generated.document_number} is ready.`,
        priority: 'IMPORTANT', relatedResourceType: 'document_request', relatedResourceId: request.request_id,
      },
    });

    recordAuditLog(null, 'CERTIFICATE_GENERATED', 'GENERATED_DOCUMENT', generated.generated_id, null, 'IU-DWAS Worker', {
      requestId: request.request_id, documentNumber: generated.document_number,
    });
    publishLiveEvent('request:changed', { resource: 'document_request', id: request.request_id, target_user_id: request.requester_id });
    log(`Certificate ${generated.document_number} generated successfully`);
    return { generatedId: generated.generated_id, documentNumber: generated.document_number };
  },
};
