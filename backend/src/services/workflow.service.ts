import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { getDatabase } from '../db/database';
import { enqueueAutomationJob } from '../automation/engine/jobQueue';
import { publishLiveEvent } from './live-events.service';
import { recordAuditLog } from '../middleware/audit.middleware';
import { TokenPayload } from '../utils/jwt';

export interface CreateRequestInput {
  documentTypeId: string;
  title: string;
  purpose?: string | null;
  priority?: 'NORMAL' | 'IMPORTANT' | 'URGENT';
  documentIds: string[];
}

function requestNumber(): string {
  return `IUDWAS-${new Date().getFullYear()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function enqueueNotification(requestId: string, userId: string, title: string, message: string, suffix: string, priority = 'NORMAL') {
  enqueueAutomationJob({
    botType: 'NOTIFICATION', requestId,
    idempotencyKey: `notify:${suffix}:${requestId}:${userId}`,
    payload: {
      userId, title, message, priority,
      relatedResourceType: 'document_request', relatedResourceId: requestId,
    },
  });
}

export function createDocumentRequest(user: TokenPayload, input: CreateRequestInput): any {
  const db = getDatabase();
  const docType = db.prepare('SELECT * FROM document_types WHERE type_id = ? AND is_active = 1').get(input.documentTypeId) as any;
  if (!docType) throw new Error('Selected document type is unavailable');
  const documentIds = [...new Set(input.documentIds.filter(Boolean))];
  if (docType.requires_document && !documentIds.length) throw new Error('At least one supporting document is required');

  for (const documentId of documentIds) {
    const doc = db.prepare("SELECT uploaded_by, status FROM documents WHERE document_id = ? AND status != 'deleted'").get(documentId) as any;
    if (!doc || (user.role === 'STUDENT' && doc.uploaded_by !== user.userId)) {
      throw new Error('A supporting document is missing or is not owned by the requester');
    }
  }

  const requestId = uuidv4();
  const instanceId = uuidv4();
  const number = requestNumber();
  const departmentId = user.departmentId || null;
  const nowKey = Date.now();
  const tx = db.transaction(() => {
    db.prepare(`
      INSERT INTO document_requests (
        request_id, request_number, requester_id, document_type_id, department_id,
        title, purpose, priority, status, current_stage, due_at, submitted_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'SUBMITTED', 'SUBMISSION', datetime('now', ?), datetime('now'), datetime('now'), datetime('now'))
    `).run(requestId, number, user.userId, input.documentTypeId, departmentId, input.title.trim(), input.purpose || null,
      input.priority || 'NORMAL', `+${Math.max(1, docType.sla_days || 5)} days`);
    db.prepare(`
      INSERT INTO workflow_instances (instance_id, request_id, workflow_key, status, current_stage, started_at, updated_at)
      VALUES (?, ?, 'STANDARD_CERTIFICATE', 'RUNNING', 'SUBMISSION', datetime('now'), datetime('now'))
    `).run(instanceId, requestId);
    db.prepare(`
      INSERT INTO approval_steps (step_id, request_id, step_order, step_name, stage, assigned_role, decision, created_at)
      VALUES (?, ?, 1, 'Department Human Verification', 'DEPT_VERIFICATION', 'DEPT_ADMIN', 'PENDING', datetime('now'))
    `).run(uuidv4(), requestId);
    db.prepare(`
      INSERT INTO approval_steps (step_id, request_id, step_order, step_name, stage, assigned_role, decision, created_at)
      VALUES (?, ?, 2, 'Faculty / HOD Approval', 'FACULTY_APPROVAL', 'FACULTY', 'PENDING', datetime('now'))
    `).run(uuidv4(), requestId);
    const attach = db.prepare('INSERT INTO request_documents (request_id, document_id) VALUES (?, ?)');
    documentIds.forEach((documentId) => attach.run(requestId, documentId));
    db.prepare(`
      INSERT INTO approval_history (history_id, request_id, actor_id, action, stage, remarks, created_at)
      VALUES (?, ?, ?, 'SUBMITTED', 'SUBMISSION', ?, datetime('now'))
    `).run(uuidv4(), requestId, user.userId, input.purpose || 'Request submitted');
  });
  tx();

  for (const documentId of documentIds) {
    enqueueAutomationJob({
      botType: 'DOCUMENT_INTAKE', requestId, documentId,
      idempotencyKey: `intake:${requestId}:${documentId}:${nowKey}`, priority: 2,
    });
  }
  if (!documentIds.length) {
    enqueueAutomationJob({
      botType: 'DOCUMENT_VERIFICATION', requestId,
      idempotencyKey: `verify:${requestId}:no-document`, priority: 3,
    });
  }
  enqueueNotification(
    requestId,
    user.userId,
    'Application Submitted',
    documentIds.length
      ? `${number} was submitted and queued for document processing.`
      : `${number} was submitted and queued for department review. This service does not require a supporting document.`,
    'submitted'
  );
  recordAuditLog(user.userId, 'DOCUMENT_REQUEST_SUBMITTED', 'DOCUMENT_REQUEST', requestId, null, 'IU-DWAS API', { requestNumber: number });
  publishLiveEvent('request:changed', { resource: 'document_request', id: requestId, actor_user_id: user.userId });
  return getRequestDetails(requestId);
}

export function getRequestDetails(requestId: string): any {
  const db = getDatabase();
  const request = db.prepare(`
    SELECT r.*, dt.name AS document_type_name, dt.code AS document_type_code,
           dt.requires_document AS requires_document,
           u.full_name AS requester_name, u.email AS requester_email,
           dep.name AS department_name, assignee.full_name AS assigned_to_name,
           gd.generated_id, gd.document_number, gd.verification_code, gd.generated_at
    FROM document_requests r
    JOIN document_types dt ON dt.type_id = r.document_type_id
    JOIN users u ON u.user_id = r.requester_id
    LEFT JOIN departments dep ON dep.department_id = r.department_id
    LEFT JOIN users assignee ON assignee.user_id = r.assigned_to
    LEFT JOIN generated_documents gd ON gd.request_id = r.request_id
    WHERE r.request_id = ?
  `).get(requestId) as any;
  if (!request) return null;
  request.requires_document = Boolean(request.requires_document);
  request.documents = db.prepare(`
    SELECT d.document_id, d.title, d.file_name, d.file_type, d.file_size, d.verification_status,
           d.extraction_confidence, d.validation_details, d.created_at
    FROM documents d JOIN request_documents rd ON rd.document_id = d.document_id
    WHERE rd.request_id = ? ORDER BY rd.attached_at
  `).all(requestId).map((doc: any) => {
    try { return { ...doc, validation_details: doc.validation_details ? JSON.parse(doc.validation_details) : null }; }
    catch { return { ...doc, validation_details: null }; }
  });
  request.steps = db.prepare(`
    SELECT s.*, au.full_name AS assigned_user_name, du.full_name AS decided_by_name
    FROM approval_steps s
    LEFT JOIN users au ON au.user_id = s.assigned_user_id
    LEFT JOIN users du ON du.user_id = s.decided_by
    WHERE s.request_id = ? ORDER BY s.step_order
  `).all(requestId);
  request.history = db.prepare(`
    SELECT h.*, u.full_name AS actor_name, u.role AS actor_role
    FROM approval_history h LEFT JOIN users u ON u.user_id = h.actor_id
    WHERE h.request_id = ? ORDER BY h.created_at ASC
  `).all(requestId);
  return request;
}

export function verifyDepartmentRequest(actor: TokenPayload, requestId: string, remarks: string, facultyUserId?: string): any {
  const db = getDatabase();
  const request = db.prepare('SELECT * FROM document_requests WHERE request_id = ?').get(requestId) as any;
  if (!request) throw new Error('Document request was not found');
  if (actor.role !== 'SUPER_ADMIN' && (actor.role !== 'DEPT_ADMIN' || actor.departmentId !== request.department_id)) {
    throw new Error('Department scope does not permit this verification');
  }
  if (request.status !== 'PENDING_DEPT_REVIEW') throw new Error('Request is not awaiting department verification');
  const docType = db.prepare('SELECT requires_document FROM document_types WHERE type_id = ?').get(request.document_type_id) as any;
  const requiresDocument = !docType || Boolean(docType.requires_document);
  const docs = db.prepare(`
    SELECT d.verification_status FROM documents d JOIN request_documents rd ON rd.document_id = d.document_id
    WHERE rd.request_id = ?
  `).all(requestId) as any[];
  if (requiresDocument && !docs.length) {
    throw new Error('Supporting documents have not passed automated field comparison');
  }
  if (docs.some((doc) => !['VALIDATED', 'READY_FOR_HUMAN_REVIEW'].includes(doc.verification_status))) {
    throw new Error('Supporting documents have not passed automated field comparison');
  }

  let facultyId = facultyUserId || null;
  if (facultyId) {
    const faculty = db.prepare("SELECT user_id, department_id FROM users WHERE user_id = ? AND role = 'FACULTY' AND is_active = 1").get(facultyId) as any;
    if (!faculty || faculty.department_id !== request.department_id) throw new Error('Selected faculty member is not active in this department');
  }

  const tx = db.transaction(() => {
    db.prepare(`
      UPDATE approval_steps SET decision = 'APPROVED', remarks = ?, decided_by = ?, decided_at = datetime('now')
      WHERE request_id = ? AND stage = 'DEPT_VERIFICATION'
    `).run(remarks, actor.userId, requestId);
    db.prepare(`
      UPDATE approval_steps SET assigned_user_id = COALESCE(?, assigned_user_id)
      WHERE request_id = ? AND stage = 'FACULTY_APPROVAL'
    `).run(facultyId, requestId);
    db.prepare(`
      UPDATE document_requests SET status = 'PENDING_APPROVAL', current_stage = 'FACULTY_APPROVAL',
          assigned_to = ?, updated_at = datetime('now') WHERE request_id = ?
    `).run(facultyId, requestId);
    db.prepare("UPDATE workflow_instances SET current_stage = 'FACULTY_APPROVAL', updated_at = datetime('now') WHERE request_id = ?").run(requestId);
    db.prepare(`
      INSERT INTO approval_history (history_id, request_id, actor_id, action, stage, remarks, created_at)
      VALUES (?, ?, ?, 'DEPARTMENT_VERIFIED', 'DEPT_VERIFICATION', ?, datetime('now'))
    `).run(uuidv4(), requestId, actor.userId, remarks);
  });
  tx();

  if (facultyId) enqueueNotification(requestId, facultyId, 'Approval Request Assigned', `${request.request_number} requires your human approval.`, 'faculty-assigned', 'IMPORTANT');
  enqueueNotification(requestId, request.requester_id, 'Department Verification Complete', `${request.request_number} was verified and moved to faculty/HOD approval.`, 'dept-verified');
  recordAuditLog(actor.userId, 'DEPARTMENT_REQUEST_VERIFIED', 'DOCUMENT_REQUEST', requestId, null, 'IU-DWAS API', { remarks, facultyId });
  publishLiveEvent('request:changed', { resource: 'document_request', id: requestId, actor_user_id: actor.userId });
  return getRequestDetails(requestId);
}

export function assignRequest(actor: TokenPayload, requestId: string, facultyUserId: string): any {
  const db = getDatabase();
  const request = db.prepare('SELECT * FROM document_requests WHERE request_id = ?').get(requestId) as any;
  if (!request) throw new Error('Document request was not found');
  if (actor.role !== 'SUPER_ADMIN' && (actor.role !== 'DEPT_ADMIN' || actor.departmentId !== request.department_id)) {
    throw new Error('Department scope does not permit assignment');
  }
  if (request.status !== 'PENDING_APPROVAL') throw new Error('Request is not ready for faculty assignment');
  const faculty = db.prepare("SELECT user_id FROM users WHERE user_id = ? AND role = 'FACULTY' AND department_id = ? AND is_active = 1").get(facultyUserId, request.department_id) as any;
  if (!faculty) throw new Error('Faculty member is not active in this department');
  db.prepare("UPDATE document_requests SET assigned_to = ?, updated_at = datetime('now') WHERE request_id = ?").run(facultyUserId, requestId);
  db.prepare("UPDATE approval_steps SET assigned_user_id = ? WHERE request_id = ? AND stage = 'FACULTY_APPROVAL'").run(facultyUserId, requestId);
  db.prepare(`INSERT INTO approval_history (history_id, request_id, actor_id, action, stage, remarks) VALUES (?, ?, ?, 'ASSIGNED', 'FACULTY_APPROVAL', ?)`)
    .run(uuidv4(), requestId, actor.userId, `Assigned to faculty user ${facultyUserId}`);
  enqueueNotification(requestId, facultyUserId, 'Approval Request Assigned', `${request.request_number} requires your decision.`, 'faculty-assigned', 'IMPORTANT');
  publishLiveEvent('request:changed', { resource: 'document_request', id: requestId, actor_user_id: actor.userId });
  return getRequestDetails(requestId);
}

export function approveFacultyRequest(actor: TokenPayload, requestId: string, remarks: string): any {
  const db = getDatabase();
  const request = db.prepare('SELECT * FROM document_requests WHERE request_id = ?').get(requestId) as any;
  if (!request) throw new Error('Document request was not found');
  if (request.status !== 'PENDING_APPROVAL') throw new Error('Request is not awaiting faculty approval');
  if (actor.role !== 'SUPER_ADMIN' && (actor.role !== 'FACULTY' || request.assigned_to !== actor.userId)) {
    throw new Error('Only the assigned faculty member can approve this request');
  }
  const tx = db.transaction(() => {
    db.prepare(`UPDATE approval_steps SET decision = 'APPROVED', remarks = ?, decided_by = ?, decided_at = datetime('now') WHERE request_id = ? AND stage = 'FACULTY_APPROVAL'`)
      .run(remarks, actor.userId, requestId);
    db.prepare("UPDATE document_requests SET status = 'APPROVED', current_stage = 'CERTIFICATE', updated_at = datetime('now') WHERE request_id = ?").run(requestId);
    db.prepare(`INSERT INTO approval_history (history_id, request_id, actor_id, action, stage, remarks) VALUES (?, ?, ?, 'FACULTY_APPROVED', 'FACULTY_APPROVAL', ?)`)
      .run(uuidv4(), requestId, actor.userId, remarks);
  });
  tx();
  enqueueAutomationJob({
    botType: 'CERTIFICATE_GENERATION', requestId,
    idempotencyKey: `certificate:${requestId}:approved`, priority: 1,
  });
  enqueueNotification(requestId, request.requester_id, 'Application Approved', `${request.request_number} was approved. Certificate generation is queued.`, 'approved', 'IMPORTANT');
  recordAuditLog(actor.userId, 'FACULTY_REQUEST_APPROVED', 'DOCUMENT_REQUEST', requestId, null, 'IU-DWAS API', { remarks });
  publishLiveEvent('request:changed', { resource: 'document_request', id: requestId, actor_user_id: actor.userId });
  return getRequestDetails(requestId);
}

export function rejectRequest(actor: TokenPayload, requestId: string, remarks: string): any {
  if (!remarks.trim()) throw new Error('A rejection reason is required');
  const db = getDatabase();
  const request = db.prepare('SELECT * FROM document_requests WHERE request_id = ?').get(requestId) as any;
  if (!request) throw new Error('Document request was not found');
  const departmentDecision = request.status === 'PENDING_DEPT_REVIEW';
  const facultyDecision = request.status === 'PENDING_APPROVAL';
  const authorized = actor.role === 'SUPER_ADMIN'
    || (departmentDecision && actor.role === 'DEPT_ADMIN' && actor.departmentId === request.department_id)
    || (facultyDecision && actor.role === 'FACULTY' && request.assigned_to === actor.userId);
  if (!authorized) throw new Error('You are not authorized to reject this request at its current stage');
  const stage = departmentDecision ? 'DEPT_VERIFICATION' : 'FACULTY_APPROVAL';
  const tx = db.transaction(() => {
    db.prepare(`UPDATE approval_steps SET decision = 'REJECTED', remarks = ?, decided_by = ?, decided_at = datetime('now') WHERE request_id = ? AND stage = ?`)
      .run(remarks, actor.userId, requestId, stage);
    db.prepare("UPDATE document_requests SET status = 'REJECTED', rejection_reason = ?, updated_at = datetime('now') WHERE request_id = ?").run(remarks, requestId);
    db.prepare("UPDATE workflow_instances SET status = 'REJECTED', completed_at = datetime('now'), updated_at = datetime('now') WHERE request_id = ?").run(requestId);
    db.prepare(`INSERT INTO approval_history (history_id, request_id, actor_id, action, stage, remarks) VALUES (?, ?, ?, 'REJECTED', ?, ?)`)
      .run(uuidv4(), requestId, actor.userId, stage, remarks);
  });
  tx();
  enqueueNotification(requestId, request.requester_id, 'Application Rejected', `${request.request_number} was rejected: ${remarks}`, 'rejected', 'IMPORTANT');
  recordAuditLog(actor.userId, 'DOCUMENT_REQUEST_REJECTED', 'DOCUMENT_REQUEST', requestId, null, 'IU-DWAS API', { stage, remarks });
  publishLiveEvent('request:changed', { resource: 'document_request', id: requestId, actor_user_id: actor.userId });
  return getRequestDetails(requestId);
}

export function resubmitRequest(actor: TokenPayload, requestId: string, documentIds: string[], remarks: string): any {
  const db = getDatabase();
  const request = db.prepare('SELECT * FROM document_requests WHERE request_id = ?').get(requestId) as any;
  if (!request || request.requester_id !== actor.userId) throw new Error('Request was not found or is not owned by you');
  if (!['NEEDS_CORRECTION', 'REJECTED'].includes(request.status)) throw new Error('Only correction or rejected requests can be resubmitted');
  const docType = db.prepare('SELECT requires_document FROM document_types WHERE type_id = ?').get(request.document_type_id) as any;
  const requiresDocument = !docType || Boolean(docType.requires_document);
  const docs = [...new Set(documentIds.filter(Boolean))];
  if (requiresDocument && !docs.length) throw new Error('Select at least one supporting document');
  for (const id of docs) {
    const owned = db.prepare("SELECT document_id FROM documents WHERE document_id = ? AND uploaded_by = ? AND status != 'deleted'").get(id, actor.userId);
    if (!owned) throw new Error('A supporting document is unavailable or not owned by you');
  }
  const submissionKey = Date.now();
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM request_documents WHERE request_id = ?').run(requestId);
    const attach = db.prepare('INSERT INTO request_documents (request_id, document_id) VALUES (?, ?)');
    docs.forEach((id) => attach.run(requestId, id));
    db.prepare(`
      UPDATE document_requests SET status = 'SUBMITTED', current_stage = 'SUBMISSION', rejection_reason = NULL,
        assigned_to = NULL, submitted_at = datetime('now'), completed_at = NULL, updated_at = datetime('now') WHERE request_id = ?
    `).run(requestId);
    db.prepare("UPDATE workflow_instances SET status = 'RUNNING', current_stage = 'SUBMISSION', completed_at = NULL, updated_at = datetime('now') WHERE request_id = ?").run(requestId);
    db.prepare("UPDATE approval_steps SET decision = 'PENDING', assigned_user_id = NULL, remarks = NULL, decided_by = NULL, decided_at = NULL WHERE request_id = ?").run(requestId);
    db.prepare(`INSERT INTO approval_history (history_id, request_id, actor_id, action, stage, remarks) VALUES (?, ?, ?, 'RESUBMITTED', 'SUBMISSION', ?)`)
      .run(uuidv4(), requestId, actor.userId, remarks || 'Corrected documents submitted');
  });
  tx();
  docs.forEach((documentId) => enqueueAutomationJob({
    botType: 'DOCUMENT_INTAKE', requestId, documentId,
    idempotencyKey: `intake:${requestId}:${documentId}:resubmit:${submissionKey}`, priority: 2,
  }));
  if (!docs.length) {
    enqueueAutomationJob({
      botType: 'DOCUMENT_VERIFICATION', requestId,
      idempotencyKey: `verify:${requestId}:no-document:resubmit:${submissionKey}`, priority: 3,
    });
  }
  publishLiveEvent('request:changed', { resource: 'document_request', id: requestId, actor_user_id: actor.userId });
  return getRequestDetails(requestId);
}
