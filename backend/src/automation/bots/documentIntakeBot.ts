import crypto from 'crypto';
import fs from 'fs';
import { getDatabase } from '../../db/database';
import { recordAuditLog } from '../../middleware/audit.middleware';
import { publishLiveEvent } from '../../services/live-events.service';
import { classifyDocument } from '../ocr/documentClassifier';
import { extractDocumentText } from '../ocr/ocrService';
import { AutomationBotModule } from '../engine/types';

async function sha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('error', reject);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

export const documentIntakeBot: AutomationBotModule = {
  type: 'DOCUMENT_INTAKE',
  async execute({ job, log, enqueue }) {
    if (!job.document_id) throw new Error('Document Intake Bot requires a document id');
    const db = getDatabase();
    const document = db.prepare('SELECT * FROM documents WHERE document_id = ?').get(job.document_id) as any;
    if (!document || document.status === 'deleted') throw new Error('Document was not found or is deleted');

    log('Calculating SHA-256 file hash');
    const fileHash = await sha256(document.file_path);
    log(`Extracting text from ${document.file_name}`);
    const extraction = await extractDocumentText(document.file_path, document.file_name);
    const classification = classifyDocument(extraction.text, document.title);
    const docType = db.prepare('SELECT type_id FROM document_types WHERE code = ? AND is_active = 1').get(classification.code) as any;
    const verificationStatus = extraction.text ? 'EXTRACTED' : 'MANUAL_REVIEW_REQUIRED';

    db.prepare(`
      UPDATE documents
      SET file_hash = ?, ocr_text = ?, extraction_confidence = ?, document_type_id = COALESCE(?, document_type_id),
          verification_status = ?, validation_details = ?, processed_at = datetime('now'), updated_at = datetime('now')
      WHERE document_id = ?
    `).run(
      fileHash,
      extraction.text || null,
      extraction.confidence,
      docType?.type_id || null,
      verificationStatus,
      JSON.stringify({ extractionMethod: extraction.method, pages: extraction.pageCount, classification }),
      document.document_id
    );

    if (job.request_id) {
      db.prepare(`
        UPDATE document_requests SET status = 'VALIDATING', updated_at = datetime('now')
        WHERE request_id = ? AND status IN ('SUBMITTED', 'VALIDATING', 'NEEDS_CORRECTION', 'FAILED')
      `).run(job.request_id);
      // One verification job per submission, not one per attachment. The
      // verification bot defers itself until every intake job has finished,
      // so it always evaluates the complete document set.
      const submission = db.prepare('SELECT submitted_at FROM document_requests WHERE request_id = ?').get(job.request_id) as any;
      enqueue({
        botType: 'DOCUMENT_VERIFICATION',
        requestId: job.request_id,
        documentId: document.document_id,
        idempotencyKey: `verify:${job.request_id}:${submission?.submitted_at || 'submission'}`,
        priority: 3,
      });
    }

    recordAuditLog(null, 'DOCUMENT_INTAKE_COMPLETED', 'DOCUMENT', document.document_id, null, 'IU-DWAS Worker', {
      fileHash, extractionMethod: extraction.method, extractedCharacters: extraction.text.length,
      classification: classification.code,
    });
    publishLiveEvent('document:changed', { resource: 'document', id: document.document_id });
    if (job.request_id) publishLiveEvent('request:changed', { resource: 'document_request', id: job.request_id });
    log(`Extraction completed: ${extraction.text.length} characters, class ${classification.code}`);
    return { fileHash, extractedCharacters: extraction.text.length, method: extraction.method, classification };
  },
};
