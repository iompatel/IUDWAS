import { Request, Response } from 'express';
import { getDatabase } from '../db/database';
import { sendError, sendSuccess } from '../utils/response';

function departmentFilter(req: Request, alias: string): { sql: string; params: any[] } {
  if (req.user!.role === 'SUPER_ADMIN') return { sql: '1=1', params: [] };
  return { sql: `${alias}.department_id = ?`, params: [req.user!.departmentId || ''] };
}

export class ReportsController {
  static overview(req: Request, res: Response): void {
    try {
      const db = getDatabase();
      const scope = departmentFilter(req, 'r');
      const requests = db.prepare(`
        SELECT status, COUNT(*) AS count FROM document_requests r WHERE ${scope.sql} GROUP BY status
      `).all(...scope.params);
      const turnaround = db.prepare(`
        SELECT ROUND(AVG((julianday(completed_at) - julianday(submitted_at)) * 24), 2) AS avg_hours
        FROM document_requests r WHERE ${scope.sql} AND completed_at IS NOT NULL
      `).get(...scope.params);
      const automation = db.prepare(`
        SELECT j.status, COUNT(*) AS count FROM automation_jobs j
        LEFT JOIN document_requests r ON r.request_id = j.request_id
        WHERE ${req.user!.role === 'SUPER_ADMIN' ? '1=1' : '(r.department_id = ? OR j.request_id IS NULL)'} GROUP BY j.status
      `).all(...(req.user!.role === 'SUPER_ADMIN' ? [] : [req.user!.departmentId || '']));
      sendSuccess(res, { requests_by_status: requests, turnaround, automation_by_status: automation });
    } catch (error: any) {
      sendError(res, 'REPORT_OVERVIEW_ERROR', error.message, 500);
    }
  }

  static documents(req: Request, res: Response): void {
    try {
      const scope = req.user!.role === 'SUPER_ADMIN' ? { sql: '1=1', params: [] as any[] } : { sql: 'd.department_id = ?', params: [req.user!.departmentId || ''] };
      const rows = getDatabase().prepare(`
        SELECT d.verification_status, d.file_type, COUNT(*) AS count,
               ROUND(AVG(d.file_size)) AS avg_file_size
        FROM documents d WHERE ${scope.sql} AND d.status != 'deleted'
        GROUP BY d.verification_status, d.file_type ORDER BY count DESC
      `).all(...scope.params);
      sendSuccess(res, rows);
    } catch (error: any) { sendError(res, 'DOCUMENT_REPORT_ERROR', error.message, 500); }
  }

  static workflows(req: Request, res: Response): void {
    try {
      const scope = departmentFilter(req, 'r');
      const rows = getDatabase().prepare(`
        SELECT dt.name AS document_type, r.status, COUNT(*) AS count,
          ROUND(AVG(CASE WHEN r.completed_at IS NOT NULL THEN (julianday(r.completed_at)-julianday(r.submitted_at))*24 END), 2) AS avg_hours
        FROM document_requests r JOIN document_types dt ON dt.type_id = r.document_type_id
        WHERE ${scope.sql} GROUP BY dt.type_id, r.status ORDER BY dt.name, r.status
      `).all(...scope.params);
      sendSuccess(res, rows);
    } catch (error: any) { sendError(res, 'WORKFLOW_REPORT_ERROR', error.message, 500); }
  }

  static automation(req: Request, res: Response): void {
    try {
      const rows = getDatabase().prepare(`
        SELECT b.bot_name, b.bot_type, COUNT(j.job_id) AS total,
          SUM(CASE WHEN j.status = 'COMPLETED' THEN 1 ELSE 0 END) AS completed,
          SUM(CASE WHEN j.status = 'FAILED' THEN 1 ELSE 0 END) AS failed,
          ROUND(AVG(br.execution_duration_ms)) AS avg_duration_ms
        FROM automation_bots b LEFT JOIN automation_jobs j ON j.bot_id = b.bot_id
        LEFT JOIN bot_runs br ON br.job_id = j.job_id GROUP BY b.bot_id ORDER BY b.bot_name
      `).all();
      sendSuccess(res, rows);
    } catch (error: any) { sendError(res, 'AUTOMATION_REPORT_ERROR', error.message, 500); }
  }

  static departments(req: Request, res: Response): void {
    try {
      const rows = getDatabase().prepare(`
        SELECT d.department_id, d.name, d.code,
          COUNT(DISTINCT u.user_id) AS users,
          COUNT(DISTINCT r.request_id) AS requests,
          COUNT(DISTINCT CASE WHEN r.status = 'READY' THEN r.request_id END) AS ready,
          COUNT(DISTINCT doc.document_id) AS documents
        FROM departments d LEFT JOIN users u ON u.department_id = d.department_id
        LEFT JOIN document_requests r ON r.department_id = d.department_id
        LEFT JOIN documents doc ON doc.department_id = d.department_id AND doc.status != 'deleted'
        WHERE (? = 'SUPER_ADMIN' OR d.department_id = ?)
        GROUP BY d.department_id ORDER BY d.name
      `).all(req.user!.role, req.user!.departmentId || '');
      sendSuccess(res, rows);
    } catch (error: any) { sendError(res, 'DEPARTMENT_REPORT_ERROR', error.message, 500); }
  }
}
