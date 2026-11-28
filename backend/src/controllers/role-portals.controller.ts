import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { Request, Response } from 'express';
import { getDatabase } from '../db/database';
import { recordAuditLog } from '../middleware/audit.middleware';
import { notifyUser } from '../services/notification.service';
import { sendError, sendSuccess } from '../utils/response';

export class RolePortalsController {
  static studentDashboard(req: Request, res: Response): void {
    try {
      const db = getDatabase();
      const userId = req.user!.userId;
      const counts = db.prepare(`
        SELECT
          COUNT(*) AS total_requests,
          SUM(CASE WHEN status IN ('SUBMITTED','VALIDATING','PENDING_DEPT_REVIEW','PENDING_APPROVAL','GENERATING') THEN 1 ELSE 0 END) AS active_requests,
          SUM(CASE WHEN status = 'READY' THEN 1 ELSE 0 END) AS ready_certificates,
          SUM(CASE WHEN status IN ('NEEDS_CORRECTION','REJECTED') THEN 1 ELSE 0 END) AS action_required
        FROM document_requests WHERE requester_id = ?
      `).get(userId) as any;
      const documentCount = (db.prepare("SELECT COUNT(*) AS count FROM documents WHERE uploaded_by = ? AND status != 'deleted'").get(userId) as any).count;
      const unread = (db.prepare('SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0').get(userId) as any).count;
      const recent = db.prepare(`
        SELECT r.*, dt.name AS document_type_name, gd.generated_id, gd.document_number
        FROM document_requests r JOIN document_types dt ON dt.type_id = r.document_type_id
        LEFT JOIN generated_documents gd ON gd.request_id = r.request_id
        WHERE r.requester_id = ? ORDER BY r.updated_at DESC LIMIT 5
      `).all(userId);
      sendSuccess(res, { summary: { ...counts, documents: documentCount, unread_notifications: unread }, recent_requests: recent });
    } catch (error: any) {
      sendError(res, 'STUDENT_DASHBOARD_ERROR', error.message, 500);
    }
  }

  static studentProfile(req: Request, res: Response): void {
    try {
      const profile = getDatabase().prepare(`
        SELECT u.user_id, u.full_name, u.email, u.avatar_url, u.department_id,
               d.name AS department_name, d.code AS department_code,
               s.student_id, s.enrollment_number, s.course_id, s.semester, s.academic_year,
               c.name AS course_name, c.code AS course_code
        FROM users u LEFT JOIN departments d ON d.department_id = u.department_id
        LEFT JOIN students s ON s.user_id = u.user_id LEFT JOIN courses c ON c.course_id = s.course_id
        WHERE u.user_id = ? AND u.role = 'STUDENT'
      `).get(req.user!.userId);
      if (!profile) { sendError(res, 'STUDENT_PROFILE_NOT_FOUND', 'Student profile was not found', 404); return; }
      sendSuccess(res, profile);
    } catch (error: any) {
      sendError(res, 'STUDENT_PROFILE_ERROR', error.message, 500);
    }
  }

  static updateStudentProfile(req: Request, res: Response): void {
    try {
      const db = getDatabase();
      const profile = db.prepare('SELECT student_id FROM students WHERE user_id = ?').get(req.user!.userId) as any;
      if (!profile) { sendError(res, 'STUDENT_PROFILE_NOT_FOUND', 'Student academic profile must be created by an administrator', 404); return; }
      db.prepare(`
        UPDATE students SET semester = COALESCE(?, semester), academic_year = COALESCE(?, academic_year), updated_at = datetime('now')
        WHERE user_id = ?
      `).run(req.body.semester ?? null, req.body.academic_year ?? null, req.user!.userId);
      recordAuditLog(req.user!.userId, 'STUDENT_PROFILE_UPDATE', 'STUDENT', profile.student_id, req.ip, req.headers['user-agent']);
      RolePortalsController.studentProfile(req, res);
    } catch (error: any) {
      sendError(res, 'STUDENT_PROFILE_UPDATE_ERROR', error.message, 500);
    }
  }

  static departmentDashboard(req: Request, res: Response): void {
    try {
      const db = getDatabase();
      const departmentId = req.user!.departmentId;
      const row = db.prepare(`
        SELECT
          (SELECT COUNT(*) FROM users WHERE department_id = ? AND role = 'STUDENT' AND is_active = 1) AS students,
          (SELECT COUNT(*) FROM users WHERE department_id = ? AND role = 'FACULTY' AND is_active = 1) AS faculty,
          (SELECT COUNT(*) FROM documents WHERE department_id = ? AND status != 'deleted') AS documents,
          (SELECT COUNT(*) FROM document_requests WHERE department_id = ? AND status = 'PENDING_DEPT_REVIEW') AS pending_verification,
          (SELECT COUNT(*) FROM document_requests WHERE department_id = ? AND status = 'PENDING_APPROVAL') AS pending_approval,
          (SELECT COUNT(*) FROM document_requests WHERE department_id = ? AND status = 'READY') AS completed
      `).get(departmentId, departmentId, departmentId, departmentId, departmentId, departmentId);
      const recent = db.prepare(`
        SELECT r.*, u.full_name AS requester_name, dt.name AS document_type_name
        FROM document_requests r JOIN users u ON u.user_id = r.requester_id
        JOIN document_types dt ON dt.type_id = r.document_type_id
        WHERE r.department_id = ? ORDER BY r.updated_at DESC LIMIT 6
      `).all(departmentId);
      sendSuccess(res, { summary: row, recent_requests: recent });
    } catch (error: any) {
      sendError(res, 'DEPARTMENT_DASHBOARD_ERROR', error.message, 500);
    }
  }

  static facultyDashboard(req: Request, res: Response): void {
    try {
      const db = getDatabase();
      const userId = req.user!.userId;
      const summary = db.prepare(`
        SELECT
          COUNT(*) AS assigned_requests,
          SUM(CASE WHEN status = 'PENDING_APPROVAL' THEN 1 ELSE 0 END) AS pending_approvals,
          SUM(CASE WHEN status IN ('APPROVED','GENERATING','READY','CLOSED') THEN 1 ELSE 0 END) AS approved_requests,
          SUM(CASE WHEN status = 'REJECTED' THEN 1 ELSE 0 END) AS rejected_requests
        FROM document_requests WHERE assigned_to = ?
      `).get(userId) as any;
      const leaves = db.prepare('SELECT COUNT(*) AS total, SUM(CASE WHEN status = \'PENDING\' THEN 1 ELSE 0 END) AS pending FROM leave_requests WHERE faculty_id = ?').get(userId);
      const assigned = db.prepare(`
        SELECT r.*, u.full_name AS requester_name, dt.name AS document_type_name
        FROM document_requests r JOIN users u ON u.user_id = r.requester_id
        JOIN document_types dt ON dt.type_id = r.document_type_id
        WHERE r.assigned_to = ? ORDER BY r.updated_at DESC LIMIT 6
      `).all(userId);
      sendSuccess(res, { summary: { ...summary, leave_requests: leaves }, assigned_requests: assigned });
    } catch (error: any) {
      sendError(res, 'FACULTY_DASHBOARD_ERROR', error.message, 500);
    }
  }

  static createLeaveRequest(req: Request, res: Response): void {
    try {
      const db = getDatabase();
      const id = uuidv4();
      const number = `LEAVE-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      db.prepare(`
        INSERT INTO leave_requests (leave_id, request_number, faculty_id, department_id, leave_type, start_date, end_date, reason, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING')
      `).run(id, number, req.user!.userId, req.user!.departmentId, req.body.leave_type, req.body.start_date, req.body.end_date, req.body.reason);
      recordAuditLog(req.user!.userId, 'FACULTY_LEAVE_SUBMITTED', 'LEAVE_REQUEST', id, req.ip, req.headers['user-agent']);
      sendSuccess(res, db.prepare('SELECT * FROM leave_requests WHERE leave_id = ?').get(id), undefined, 201);
    } catch (error: any) {
      sendError(res, 'LEAVE_REQUEST_ERROR', error.message, 400);
    }
  }

  static listLeaveRequests(req: Request, res: Response): void {
    try {
      const db = getDatabase();
      const user = req.user!;
      let where = 'l.faculty_id = ?';
      let params: any[] = [user.userId];
      if (user.role === 'SUPER_ADMIN') { where = '1=1'; params = []; }
      else if (user.role === 'DEPT_ADMIN') { where = 'l.department_id = ?'; params = [user.departmentId || '']; }
      const rows = db.prepare(`
        SELECT l.*, u.full_name AS faculty_name, d.name AS department_name, dec.full_name AS decided_by_name
        FROM leave_requests l JOIN users u ON u.user_id = l.faculty_id
        LEFT JOIN departments d ON d.department_id = l.department_id LEFT JOIN users dec ON dec.user_id = l.decided_by
        WHERE ${where} ORDER BY l.created_at DESC
      `).all(...params);
      sendSuccess(res, rows);
    } catch (error: any) {
      sendError(res, 'LEAVE_LIST_ERROR', error.message, 500);
    }
  }

  static decideLeaveRequest(req: Request, res: Response): void {
    try {
      const db = getDatabase();
      const leave = db.prepare('SELECT * FROM leave_requests WHERE leave_id = ?').get(req.params.id) as any;
      if (!leave) { sendError(res, 'LEAVE_NOT_FOUND', 'Leave request was not found', 404); return; }
      if (req.user!.role !== 'SUPER_ADMIN' && (req.user!.role !== 'DEPT_ADMIN' || req.user!.departmentId !== leave.department_id)) {
        sendError(res, 'LEAVE_FORBIDDEN', 'You cannot decide leave requests outside your department', 403); return;
      }
      if (leave.status !== 'PENDING') { sendError(res, 'LEAVE_ALREADY_DECIDED', 'Leave request already has a decision', 400); return; }
      db.prepare(`
        UPDATE leave_requests SET status = ?, remarks = ?, decided_by = ?, decided_at = datetime('now'), updated_at = datetime('now') WHERE leave_id = ?
      `).run(req.body.decision, req.body.remarks, req.user!.userId, leave.leave_id);
      notifyUser({ userId: leave.faculty_id, title: `Leave Request ${req.body.decision}`, message: `${leave.request_number}: ${req.body.remarks}`, relatedResourceType: 'leave_request', relatedResourceId: leave.leave_id });
      recordAuditLog(req.user!.userId, 'FACULTY_LEAVE_DECIDED', 'LEAVE_REQUEST', leave.leave_id, req.ip, req.headers['user-agent'], { decision: req.body.decision });
      sendSuccess(res, db.prepare('SELECT * FROM leave_requests WHERE leave_id = ?').get(leave.leave_id));
    } catch (error: any) {
      sendError(res, 'LEAVE_DECISION_ERROR', error.message, 500);
    }
  }
}
