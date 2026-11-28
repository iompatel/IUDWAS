import { getDatabase } from '../../db/database';
import { recordAuditLog } from '../../middleware/audit.middleware';
import { publishLiveEvent } from '../../services/live-events.service';
import { autoAdvanceDemoRequest, isDemoAutoApprovalEnabled } from '../../services/demo-automation.service';
import { isAutoApprovalEnabled, maybeAutoApproveRequest } from '../../services/auto-approval.service';
import { validateStudentDocument } from '../ocr/fieldValidator';
import { AutomationBotModule, JobDeferredError } from '../engine/types';

function applyAutomatedDecision(requestId: string): boolean {
  if (isDemoAutoApprovalEnabled()) return autoAdvanceDemoRequest(requestId);
  if (isAutoApprovalEnabled()) return maybeAutoApproveRequest(requestId).approved;
  return false;
}

export const documentVerificationBot: AutomationBotModule = {
  type: 'DOCUMENT_VERIFICATION',
  async execute({ job, log, enqueue }) {
    if (!job.request_id) throw new Error('Document Verification Bot requires a request id');
    const db = getDatabase();
    const request = db.prepare(`
      SELECT r.*, dt.requires_document, u.full_name, u.email, s.enrollment_number
      FROM document_requests r
      JOIN users u ON u.user_id = r.requester_id
      JOIN document_types dt ON dt.type_id = r.document_type_id
      LEFT JOIN students s ON s.user_id = r.requester_id
      WHERE r.request_id = ?
    `).get(job.request_id) as any;
    if (!request) throw new Error('Document request was not found');

    const documents = db.prepare(`
      SELECT d.* FROM documents d
      JOIN request_documents rd ON rd.document_id = d.document_id
      WHERE rd.request_id = ? AND d.status != 'deleted'
    `).all(request.request_id) as any[];
    if (!documents.length && Boolean(request.requires_document)) {
      throw new Error('Request has no supporting documents');
    }
    if (documents.length && !request.enrollment_number) {
      throw new Error('Requester has no student academic profile');
    }

    // Wait for every intake job for this submission before comparing fields.
    // Without this barrier the first intake job can trigger verification
    // while other attachments are still being hashed/OCR'd, which would
    // evaluate an incomplete document set.
    if (documents.length) {
      const placeholders = documents.map(() => '?').join(',');
      const pendingIntake = db.prepare(`
        SELECT COUNT(*) AS count
        FROM automation_jobs j JOIN automation_bots b ON b.bot_id = j.bot_id
        WHERE j.request_id = ? AND b.bot_type = 'DOCUMENT_INTAKE'
          AND j.status IN ('PENDING', 'RUNNING', 'RETRYING')
          AND j.document_id IN (${placeholders})
      `).get(request.request_id, ...documents.map((document) => document.document_id)) as any;
      if (pendingIntake.count > 0) {
        throw new JobDeferredError(`Waiting for ${pendingIntake.count} document intake job(s) to finish`, 3);
      }

      const failedIntake = db.prepare(`
        SELECT COUNT(*) AS count
        FROM automation_jobs j JOIN automation_bots b ON b.bot_id = j.bot_id
        WHERE j.request_id = ? AND b.bot_type = 'DOCUMENT_INTAKE'
          AND j.status = 'FAILED'
          AND j.document_id IN (${placeholders})
      `).get(request.request_id, ...documents.map((document) => document.document_id)) as any;
      if (failedIntake.count > 0) {
        throw new Error('One or more supporting documents failed automated intake');
      }
    }

    const alreadyVerified = ['PENDING_DEPT_REVIEW', 'PENDING_APPROVAL', 'APPROVED', 'GENERATING', 'READY', 'CLOSED'].includes(request.status)
      && (documents.length === 0 || documents.every((document) => ['VALIDATED', 'READY_FOR_HUMAN_REVIEW'].includes(document.verification_status)));
    if (alreadyVerified) {
      log('Automated verification already completed for this submission; skipping duplicate run');
      const autoApproved = applyAutomatedDecision(request.request_id);
      return {
        passed: true, confidence: 1, outcomes: [], skipped: true,
        noDocumentRequired: !documents.length, autoApproved,
      };
    }

    const automaticApprovalConfigured = isDemoAutoApprovalEnabled() || isAutoApprovalEnabled();
    log(documents.length
      ? `Validating ${documents.length} supporting document(s) against the student record`
      : 'No supporting document is required; routing to the configured approval policy');
    const outcomes = documents.map((document) => {
      if (!document.ocr_text) {
        return {
          documentId: document.document_id,
          valid: false,
          confidence: 0,
          reason: 'No extractable text was found; manual correction or a clearer document is required',
          checks: [],
        };
      }
      return {
        documentId: document.document_id,
        ...validateStudentDocument(document.ocr_text, {
          full_name: request.full_name,
          email: request.email,
          enrollment_number: request.enrollment_number,
        }),
      };
    });
    const allValid = outcomes.every((outcome) => outcome.valid);
    const confidence = outcomes.length
      ? outcomes.reduce((sum, outcome) => sum + outcome.confidence, 0) / outcomes.length
      : 1;
    const historyAction = !documents.length
      ? 'AUTOMATED_VALIDATION_SKIPPED'
      : allValid ? 'AUTOMATED_VALIDATION_PASSED' : 'AUTOMATED_VALIDATION_NEEDS_CORRECTION';
    const historyRemarks = !documents.length
      ? `No supporting document is required for this service. Routed to the ${automaticApprovalConfigured ? 'automated approval policy' : 'manual approval queue'}.`
      : `Automated comparison confidence ${(confidence * 100).toFixed(0)}%. ${automaticApprovalConfigured ? 'Eligible for the configured automated approval policy.' : 'Manual verification remains required.'}`;

    const updateDocument = db.prepare(`
      UPDATE documents SET verification_status = ?, validation_details = ?, updated_at = datetime('now')
      WHERE document_id = ?
    `);
    const tx = db.transaction(() => {
      for (const outcome of outcomes) {
        updateDocument.run(
          outcome.valid ? 'VALIDATED' : 'CORRECTION_REQUIRED',
          JSON.stringify(outcome),
          outcome.documentId
        );
      }
      db.prepare(`
        UPDATE document_requests
        SET status = ?, current_stage = 'DEPT_VERIFICATION', rejection_reason = ?, updated_at = datetime('now')
        WHERE request_id = ? AND status IN ('SUBMITTED', 'VALIDATING', 'NEEDS_CORRECTION', 'FAILED')
      `).run(
        allValid ? 'PENDING_DEPT_REVIEW' : 'NEEDS_CORRECTION',
        allValid ? null : 'Automated field comparison found missing or mismatched information.',
        request.request_id
      );
      db.prepare(`
        UPDATE workflow_instances SET current_stage = 'DEPT_VERIFICATION', updated_at = datetime('now')
        WHERE request_id = ?
      `).run(request.request_id);
      db.prepare(`
        INSERT INTO approval_history (history_id, request_id, actor_id, action, stage, remarks, created_at)
        VALUES (lower(hex(randomblob(16))), ?, NULL, ?, 'DEPT_VERIFICATION', ?, datetime('now'))
      `).run(
        request.request_id,
        historyAction,
        historyRemarks
      );
    });
    tx();

    enqueue({
      botType: 'NOTIFICATION',
      requestId: request.request_id,
      idempotencyKey: `notify:verification:${request.request_id}:${allValid ? 'passed' : 'correction'}`,
      payload: {
        userId: request.requester_id,
        title: allValid
          ? automaticApprovalConfigured ? 'Documents Passed Automated Validation' : 'Documents Ready for Department Review'
          : 'Document Correction Required',
        message: !documents.length
          ? automaticApprovalConfigured
            ? `${request.request_number} does not require supporting evidence and is being evaluated by the automated approval policy.`
            : `${request.request_number} does not require a supporting document and is awaiting department verification.`
          : allValid
            ? automaticApprovalConfigured
              ? `${request.request_number} passed automated field comparison and is being evaluated by the approval policy.`
              : `${request.request_number} passed automated field comparison and is awaiting department verification.`
            : `${request.request_number} needs a clearer or corrected supporting document. Review the validation details and resubmit.`,
        priority: allValid ? 'NORMAL' : 'IMPORTANT',
        relatedResourceType: 'document_request',
        relatedResourceId: request.request_id,
      },
    });

    if (allValid && request.department_id && !automaticApprovalConfigured) {
      const admins = db.prepare("SELECT user_id FROM users WHERE role = 'DEPT_ADMIN' AND department_id = ? AND is_active = 1").all(request.department_id) as any[];
      for (const admin of admins) {
        enqueue({
          botType: 'NOTIFICATION', requestId: request.request_id,
          idempotencyKey: `notify:dept-review:${request.request_id}:${admin.user_id}`,
          payload: {
            userId: admin.user_id,
            title: 'Request Awaiting Human Verification',
            message: documents.length
              ? `${request.request_number} completed automated checks and requires department verification.`
              : `${request.request_number} requires department verification.`,
            priority: 'IMPORTANT', relatedResourceType: 'document_request', relatedResourceId: request.request_id,
          },
        });
      }
    }

    recordAuditLog(null, 'AUTOMATED_DOCUMENT_VALIDATION', 'DOCUMENT_REQUEST', request.request_id, null, 'IU-DWAS Worker', {
      passed: allValid, confidence, outcomes, documentsRequired: Boolean(request.requires_document),
    });
    publishLiveEvent('document:changed', { resource: 'document', id: job.document_id || undefined });
    publishLiveEvent('request:changed', { resource: 'document_request', id: request.request_id });

    const autoApproved = allValid ? applyAutomatedDecision(request.request_id) : false;
    log(!documents.length
      ? autoApproved
        ? 'No supporting document required; approved by automation policy'
        : 'No supporting document required; routed to human department review'
      : allValid
        ? autoApproved
          ? 'Automated comparison passed; approved by automation policy'
          : 'Automated comparison passed; routed to human department review'
        : 'Mismatch detected; correction requested');
    return {
      passed: allValid, confidence, outcomes,
      noDocumentRequired: !documents.length,
      autoApproved,
    };
  },
};
