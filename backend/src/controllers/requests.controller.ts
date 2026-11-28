import { Request, Response } from 'express';
import { getDatabase } from '../db/database';
import { sendError, sendSuccess } from '../utils/response';
import { createDocumentRequest, getRequestDetails, resubmitRequest } from '../services/workflow.service';
import { canAccessRequest, requestScopeSql } from '../services/request-access.service';

export class RequestsController {
  static listDocumentTypes(req: Request, res: Response): void {
    try {
      const rows = getDatabase().prepare(`
        SELECT type_id, name, code, description, requires_approval, requires_document, sla_days, is_active, created_at
        FROM document_types WHERE is_active = 1 ORDER BY name
      `).all().map((row: any) => ({
        ...row,
        requires_approval: Boolean(row.requires_approval),
        requires_document: Boolean(row.requires_document),
        is_active: Boolean(row.is_active),
      }));
      sendSuccess(res, rows);
    } catch (error: any) {
      sendError(res, 'DOCUMENT_TYPES_ERROR', error.message, 500);
    }
  }

  static create(req: Request, res: Response): void {
    try {
      const user = req.user!;
      if (user.role !== 'STUDENT') {
        sendError(res, 'STUDENT_ONLY', 'Certificate requests must be submitted from a student account', 403);
        return;
      }
      const created = createDocumentRequest(user, {
        documentTypeId: req.body.document_type_id,
        title: req.body.title,
        purpose: req.body.purpose,
        priority: req.body.priority,
        documentIds: req.body.document_ids,
      });
      sendSuccess(res, created, undefined, 201);
    } catch (error: any) {
      sendError(res, 'REQUEST_CREATE_ERROR', error.message, 400);
    }
  }

  static list(req: Request, res: Response): void {
    try {
      const db = getDatabase();
      const user = req.user!;
      const page = Number(req.query.page || 1);
      const limit = Number(req.query.limit || 10);
      const offset = (page - 1) * limit;
      const status = String(req.query.status || '');
      const search = String(req.query.search || '').trim();
      const scope = requestScopeSql(user);
      const where = [scope.clause];
      const params = [...scope.params];
      if (status) { where.push('r.status = ?'); params.push(status); }
      if (search) {
        where.push('(r.request_number LIKE ? OR r.title LIKE ? OR u.full_name LIKE ?)');
        params.push(`%${search}%`, `%${search}%`, `%${search}%`);
      }
      const whereSql = where.join(' AND ');
      const total = (db.prepare(`
        SELECT COUNT(*) AS count FROM document_requests r JOIN users u ON u.user_id = r.requester_id WHERE ${whereSql}
      `).get(...params) as any).count;
      const rows = db.prepare(`
        SELECT r.*, dt.name AS document_type_name, dt.code AS document_type_code,
               u.full_name AS requester_name, dep.name AS department_name,
               assignee.full_name AS assigned_to_name, gd.document_number, gd.generated_id
        FROM document_requests r
        JOIN document_types dt ON dt.type_id = r.document_type_id
        JOIN users u ON u.user_id = r.requester_id
        LEFT JOIN departments dep ON dep.department_id = r.department_id
        LEFT JOIN users assignee ON assignee.user_id = r.assigned_to
        LEFT JOIN generated_documents gd ON gd.request_id = r.request_id
        WHERE ${whereSql}
        ORDER BY r.updated_at DESC LIMIT ? OFFSET ?
      `).all(...params, limit, offset);
      sendSuccess(res, rows, { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) });
    } catch (error: any) {
      sendError(res, 'REQUEST_LIST_ERROR', error.message, 500);
    }
  }

  static get(req: Request, res: Response): void {
    try {
      const details = getRequestDetails(String(req.params.id));
      if (!details) {
        sendError(res, 'REQUEST_NOT_FOUND', 'Document request was not found', 404);
        return;
      }
      if (!canAccessRequest(req.user!, details)) {
        sendError(res, 'REQUEST_FORBIDDEN', 'You do not have access to this request', 403);
        return;
      }
      sendSuccess(res, details);
    } catch (error: any) {
      sendError(res, 'REQUEST_GET_ERROR', error.message, 500);
    }
  }

  static history(req: Request, res: Response): void {
    try {
      const details = getRequestDetails(String(req.params.id));
      if (!details) {
        sendError(res, 'REQUEST_NOT_FOUND', 'Document request was not found', 404);
        return;
      }
      if (!canAccessRequest(req.user!, details)) {
        sendError(res, 'REQUEST_FORBIDDEN', 'You do not have access to this request history', 403);
        return;
      }
      sendSuccess(res, { request_id: details.request_id, request_number: details.request_number, steps: details.steps, history: details.history });
    } catch (error: any) {
      sendError(res, 'REQUEST_HISTORY_ERROR', error.message, 500);
    }
  }

  static resubmit(req: Request, res: Response): void {
    try {
      const updated = resubmitRequest(req.user!, String(req.params.id), req.body.document_ids, req.body.remarks);
      sendSuccess(res, updated);
    } catch (error: any) {
      sendError(res, 'REQUEST_RESUBMIT_ERROR', error.message, 400);
    }
  }

  static pendingApprovals(req: Request, res: Response): void {
    try {
      const db = getDatabase();
      const user = req.user!;
      let clause = '1=0';
      const params: any[] = [];
      if (user.role === 'SUPER_ADMIN') clause = "r.status IN ('PENDING_DEPT_REVIEW', 'PENDING_APPROVAL')";
      else if (user.role === 'DEPT_ADMIN') {
        clause = "r.status = 'PENDING_DEPT_REVIEW' AND r.department_id = ?";
        params.push(user.departmentId || '');
      } else if (user.role === 'FACULTY') {
        clause = "r.status = 'PENDING_APPROVAL' AND r.assigned_to = ?";
        params.push(user.userId);
      }
      const rows = db.prepare(`
        SELECT r.*, dt.name AS document_type_name, u.full_name AS requester_name,
               dep.name AS department_name, assignee.full_name AS assigned_to_name
        FROM document_requests r
        JOIN document_types dt ON dt.type_id = r.document_type_id
        JOIN users u ON u.user_id = r.requester_id
        LEFT JOIN departments dep ON dep.department_id = r.department_id
        LEFT JOIN users assignee ON assignee.user_id = r.assigned_to
        WHERE ${clause} ORDER BY r.priority DESC, r.due_at ASC
      `).all(...params);
      sendSuccess(res, rows);
    } catch (error: any) {
      sendError(res, 'PENDING_APPROVALS_ERROR', error.message, 500);
    }
  }
}
