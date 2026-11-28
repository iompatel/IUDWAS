import { v4 as uuidv4 } from 'uuid';
import { config } from '../config';
import { getDatabase } from '../db/database';
import { enqueueAutomationJob } from '../automation/engine/jobQueue';
import { recordAuditLog } from '../middleware/audit.middleware';
import { logger } from '../utils/logger';
import { publishLiveEvent } from './live-events.service';

export interface AutoApprovalResult {
  approved: boolean;
  reason: string;
  confidence?: number;
}

function enqueueNotification(requestId: string, userId: string, title: string, message: string, suffix: string) {
  enqueueAutomationJob({
    botType: 'NOTIFICATION',
    requestId,
    priority: 2,
    idempotencyKey: `notify:auto-approval:${suffix}:${requestId}:${userId}`,
    payload: {
      userId,
      title,
      message,
      priority: 'IMPORTANT',
      relatedResourceType: 'document_request',
      relatedResourceId: requestId,
    },
  });
}

/**
 * Production auto-approval policy.
 *
 * This is intentionally separate from AUTO_APPROVE_DEMO:
 * - It never impersonates a human account.
 * - It only runs after automated document validation has passed.
 * - It can never approve a request whose documents are missing or in correction.
 * - Every decision is recorded with a NULL actor and an explicit
 *   SYSTEM_AUTO_APPROVAL audit action.
 */
export function isAutoApprovalEnabled(): boolean {
  return Boolean(config.autoApprovalEnabled);
}

function documentConfidence(document: any): number {
  const stored = Number(document.extraction_confidence);
  if (Number.isFinite(stored) && stored > 0) return stored;
  try {
    const details = JSON.parse(document.validation_details || '{}');
    const validated = Number(details.confidence);
    if (Number.isFinite(validated) && validated > 0) return validated;
  } catch {
    // Fall through to the verification status below.
  }
  return ['VALIDATED', 'READY_FOR_HUMAN_REVIEW'].includes(document.verification_status) ? 1 : 0;
}

export function maybeAutoApproveRequest(requestId: string): AutoApprovalResult {
  if (!config.autoApprovalEnabled) return { approved: false, reason: 'AUTO_APPROVAL_DISABLED' };

  const db = getDatabase();
  const request = db.prepare(`
    SELECT r.*, dt.code AS document_type_code, dt.name AS document_type_name, dt.requires_document
    FROM document_requests r
    JOIN document_types dt ON dt.type_id = r.document_type_id
    WHERE r.request_id = ?
  `).get(requestId) as any;
  if (!request) return { approved: false, reason: 'REQUEST_NOT_FOUND' };
  if (request.status !== 'PENDING_DEPT_REVIEW') return { approved: false, reason: `STATUS_${request.status}` };

  const documents = db.prepare(`
    SELECT d.document_id, d.verification_status, d.extraction_confidence, d.validation_details, d.ocr_text
    FROM documents d
    JOIN request_documents rd ON rd.document_id = d.document_id
    WHERE rd.request_id = ? AND d.status != 'deleted'
  `).all(requestId) as any[];

  if (request.requires_document && !documents.length) {
    return { approved: false, reason: 'SUPPORTING_DOCUMENT_REQUIRED' };
  }
  if (documents.some((document) => !['VALIDATED', 'READY_FOR_HUMAN_REVIEW'].includes(document.verification_status))) {
    return { approved: false, reason: 'DOCUMENTS_NOT_READY_FOR_DECISION' };
  }

  const confidence = documents.length
    ? Math.min(...documents.map((document) => documentConfidence(document)))
    : 1;
  if (confidence < config.autoApprovalMinConfidence) {
    return { approved: false, reason: 'CONFIDENCE_BELOW_THRESHOLD', confidence };
  }

  const allowedTypes = config.autoApprovalDocumentTypes;
  if (!allowedTypes.includes('*') && !allowedTypes.includes(String(request.document_type_code).toUpperCase())) {
    return { approved: false, reason: 'DOCUMENT_TYPE_NOT_AUTO_APPROVABLE', confidence };
  }

  const policyRemarks = `Automated policy approval after validation passed (confidence ${(confidence * 100).toFixed(0)}%).`;
  const tx = db.transaction(() => {
    db.prepare(`
      UPDATE approval_steps
      SET decision = 'APPROVED', remarks = ?, decided_by = NULL, decided_at = datetime('now')
      WHERE request_id = ? AND stage IN ('DEPT_VERIFICATION', 'FACULTY_APPROVAL')
    `).run(policyRemarks, requestId);
    db.prepare(`
      UPDATE document_requests
      SET status = 'APPROVED', current_stage = 'CERTIFICATE', assigned_to = NULL, updated_at = datetime('now')
      WHERE request_id = ? AND status = 'PENDING_DEPT_REVIEW'
    `).run(requestId);
    db.prepare(`
      UPDATE workflow_instances SET current_stage = 'CERTIFICATE', updated_at = datetime('now')
      WHERE request_id = ? AND status = 'RUNNING'
    `).run(requestId);
    db.prepare(`
      INSERT INTO approval_history (history_id, request_id, actor_id, action, stage, remarks, created_at)
      VALUES (?, ?, NULL, 'AUTO_DEPARTMENT_VERIFIED', 'DEPT_VERIFICATION', ?, datetime('now'))
    `).run(uuidv4(), requestId, policyRemarks);
    db.prepare(`
      INSERT INTO approval_history (history_id, request_id, actor_id, action, stage, remarks, created_at)
      VALUES (?, ?, NULL, 'AUTO_FACULTY_APPROVED', 'FACULTY_APPROVAL', ?, datetime('now'))
    `).run(uuidv4(), requestId, policyRemarks);
  });
  tx();

  enqueueAutomationJob({
    botType: 'CERTIFICATE_GENERATION',
    requestId,
    priority: 1,
    idempotencyKey: `certificate:${requestId}:auto-approved`,
  });
  enqueueNotification(
    requestId,
    request.requester_id,
    'Application Automatically Approved',
    `${request.request_number} passed automated validation and was approved by the configured automation policy. Certificate generation is queued.`,
    'approved'
  );
  recordAuditLog(null, 'SYSTEM_AUTO_APPROVAL', 'DOCUMENT_REQUEST', requestId, null, 'IU-DWAS Worker', {
    policy: 'AUTO_APPROVAL_ENABLED',
    documentType: request.document_type_code,
    confidence,
    documentCount: documents.length,
  });
  publishLiveEvent('request:changed', { resource: 'document_request', id: requestId });
  logger.warn(`SYSTEM_AUTO_APPROVAL approved ${request.request_number} (${request.document_type_code}, confidence ${(confidence * 100).toFixed(0)}%).`);
  return { approved: true, reason: 'AUTO_APPROVED', confidence };
}
