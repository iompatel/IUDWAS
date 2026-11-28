import { v4 as uuidv4 } from 'uuid';
import { Request, Response } from 'express';
import { getDatabase } from '../db/database';
import { recordAuditLog } from '../middleware/audit.middleware';
import { sendError, sendSuccess } from '../utils/response';

function enforceDepartment(req: Request, departmentId: string | null): boolean {
  return req.user!.role === 'SUPER_ADMIN' || (!!departmentId && req.user!.departmentId === departmentId);
}

export class AcademicController {
  static listCourses(req: Request, res: Response): void {
    try {
      const rows = getDatabase().prepare(`
        SELECT c.*, d.name AS department_name,
          (SELECT COUNT(*) FROM students s WHERE s.course_id = c.course_id) AS student_count
        FROM courses c LEFT JOIN departments d ON d.department_id = c.department_id
        WHERE c.is_active = 1 ORDER BY c.name
      `).all().map((row: any) => ({ ...row, is_active: Boolean(row.is_active) }));
      sendSuccess(res, rows);
    } catch (error: any) { sendError(res, 'COURSES_LIST_ERROR', error.message, 500); }
  }

  static createCourse(req: Request, res: Response): void {
    try {
      const effectiveDepartmentId = req.user!.role === 'DEPT_ADMIN' ? req.user!.departmentId : (req.body.department_id || null);
      if (!enforceDepartment(req, effectiveDepartmentId)) {
        sendError(res, 'DEPARTMENT_SCOPE_FORBIDDEN', 'You cannot create a course outside your department', 403); return;
      }
      const id = uuidv4();
      const db = getDatabase();
      db.prepare(`INSERT INTO courses (course_id, name, code, department_id, duration_years) VALUES (?, ?, ?, ?, ?)`)
        .run(id, req.body.name, String(req.body.code).toUpperCase(), effectiveDepartmentId, req.body.duration_years || 4);
      recordAuditLog(req.user!.userId, 'COURSE_CREATED', 'COURSE', id, req.ip, req.headers['user-agent']);
      sendSuccess(res, db.prepare('SELECT * FROM courses WHERE course_id = ?').get(id), undefined, 201);
    } catch (error: any) { sendError(res, 'COURSE_CREATE_ERROR', error.message, 400); }
  }

  static updateCourse(req: Request, res: Response): void {
    try {
      const db = getDatabase();
      const course = db.prepare('SELECT * FROM courses WHERE course_id = ?').get(req.params.id) as any;
      if (!course) { sendError(res, 'COURSE_NOT_FOUND', 'Course was not found', 404); return; }
      if (!enforceDepartment(req, course.department_id)) { sendError(res, 'DEPARTMENT_SCOPE_FORBIDDEN', 'You cannot update this course', 403); return; }
      db.prepare(`
        UPDATE courses SET name = COALESCE(?, name), code = COALESCE(?, code),
          duration_years = COALESCE(?, duration_years), is_active = COALESCE(?, is_active)
        WHERE course_id = ?
      `).run(req.body.name ?? null, req.body.code ? String(req.body.code).toUpperCase() : null,
        req.body.duration_years ?? null, req.body.is_active === undefined ? null : req.body.is_active ? 1 : 0, course.course_id);
      recordAuditLog(req.user!.userId, 'COURSE_UPDATED', 'COURSE', course.course_id, req.ip, req.headers['user-agent']);
      sendSuccess(res, db.prepare('SELECT * FROM courses WHERE course_id = ?').get(course.course_id));
    } catch (error: any) { sendError(res, 'COURSE_UPDATE_ERROR', error.message, 400); }
  }

  static listStudents(req: Request, res: Response): void {
    try {
      const departmentClause = req.user!.role === 'SUPER_ADMIN' ? '1=1' : 'u.department_id = ?';
      const params = req.user!.role === 'SUPER_ADMIN' ? [] : [req.user!.departmentId || ''];
      const rows = getDatabase().prepare(`
        SELECT u.user_id, u.full_name, u.email, u.avatar_url, u.is_active, u.department_id,
          d.name AS department_name, s.student_id, s.enrollment_number, s.course_id,
          c.name AS course_name, c.code AS course_code, s.semester, s.academic_year
        FROM users u LEFT JOIN students s ON s.user_id = u.user_id
        LEFT JOIN departments d ON d.department_id = u.department_id LEFT JOIN courses c ON c.course_id = s.course_id
        WHERE u.role = 'STUDENT' AND ${departmentClause} ORDER BY u.full_name
      `).all(...params).map((row: any) => ({ ...row, is_active: Boolean(row.is_active) }));
      sendSuccess(res, rows);
    } catch (error: any) { sendError(res, 'STUDENTS_LIST_ERROR', error.message, 500); }
  }

  static upsertStudent(req: Request, res: Response): void {
    try {
      const db = getDatabase();
      const user = db.prepare("SELECT user_id, department_id FROM users WHERE user_id = ? AND role = 'STUDENT'").get(req.params.id) as any;
      if (!user) { sendError(res, 'STUDENT_NOT_FOUND', 'Student user was not found', 404); return; }
      if (!enforceDepartment(req, user.department_id)) { sendError(res, 'DEPARTMENT_SCOPE_FORBIDDEN', 'You cannot manage this student', 403); return; }
      const existing = db.prepare('SELECT student_id FROM students WHERE user_id = ?').get(user.user_id) as any;
      if (existing) {
        db.prepare(`UPDATE students SET enrollment_number = ?, course_id = ?, semester = ?, academic_year = ?, updated_at = datetime('now') WHERE user_id = ?`)
          .run(req.body.enrollment_number, req.body.course_id || null, req.body.semester, req.body.academic_year, user.user_id);
      } else {
        db.prepare(`INSERT INTO students (student_id, user_id, enrollment_number, department_id, course_id, semester, academic_year) VALUES (?, ?, ?, ?, ?, ?, ?)`)
          .run(uuidv4(), user.user_id, req.body.enrollment_number, user.department_id, req.body.course_id || null, req.body.semester, req.body.academic_year);
      }
      recordAuditLog(req.user!.userId, 'STUDENT_PROFILE_ADMIN_UPDATE', 'STUDENT', user.user_id, req.ip, req.headers['user-agent']);
      const profile = db.prepare('SELECT * FROM students WHERE user_id = ?').get(user.user_id);
      sendSuccess(res, profile);
    } catch (error: any) { sendError(res, 'STUDENT_PROFILE_SAVE_ERROR', error.message, 400); }
  }

  static listFaculty(req: Request, res: Response): void {
    try {
      const departmentClause = req.user!.role === 'SUPER_ADMIN' ? '1=1' : 'u.department_id = ?';
      const params = req.user!.role === 'SUPER_ADMIN' ? [] : [req.user!.departmentId || ''];
      const rows = getDatabase().prepare(`
        SELECT u.user_id, u.full_name, u.email, u.avatar_url, u.is_active, u.department_id,
          d.name AS department_name, f.faculty_id, COALESCE(f.employee_id, u.employee_id) AS employee_id,
          f.designation,
          (SELECT COUNT(*) FROM document_requests r WHERE r.assigned_to = u.user_id AND r.status = 'PENDING_APPROVAL') AS pending_assignments
        FROM users u LEFT JOIN faculty f ON f.user_id = u.user_id
        LEFT JOIN departments d ON d.department_id = u.department_id
        WHERE u.role = 'FACULTY' AND ${departmentClause} ORDER BY u.full_name
      `).all(...params).map((row: any) => ({ ...row, is_active: Boolean(row.is_active) }));
      sendSuccess(res, rows);
    } catch (error: any) { sendError(res, 'FACULTY_LIST_ERROR', error.message, 500); }
  }

  static upsertFaculty(req: Request, res: Response): void {
    try {
      const db = getDatabase();
      const user = db.prepare("SELECT user_id, department_id, employee_id FROM users WHERE user_id = ? AND role = 'FACULTY'").get(req.params.id) as any;
      if (!user) { sendError(res, 'FACULTY_NOT_FOUND', 'Faculty user was not found', 404); return; }
      if (!enforceDepartment(req, user.department_id)) { sendError(res, 'DEPARTMENT_SCOPE_FORBIDDEN', 'You cannot manage this faculty member', 403); return; }
      const employeeId = req.body.employee_id || user.employee_id;
      if (!employeeId) { sendError(res, 'EMPLOYEE_ID_REQUIRED', 'Employee ID is required', 400); return; }
      const existing = db.prepare('SELECT faculty_id FROM faculty WHERE user_id = ?').get(user.user_id) as any;
      if (existing) {
        db.prepare(`UPDATE faculty SET employee_id = ?, designation = ?, updated_at = datetime('now') WHERE user_id = ?`)
          .run(employeeId, req.body.designation, user.user_id);
      } else {
        db.prepare(`INSERT INTO faculty (faculty_id, user_id, employee_id, department_id, designation) VALUES (?, ?, ?, ?, ?)`)
          .run(uuidv4(), user.user_id, employeeId, user.department_id, req.body.designation);
      }
      recordAuditLog(req.user!.userId, 'FACULTY_PROFILE_ADMIN_UPDATE', 'FACULTY', user.user_id, req.ip, req.headers['user-agent']);
      sendSuccess(res, db.prepare('SELECT * FROM faculty WHERE user_id = ?').get(user.user_id));
    } catch (error: any) { sendError(res, 'FACULTY_PROFILE_SAVE_ERROR', error.message, 400); }
  }

  static listDocumentTypes(req: Request, res: Response): void {
    try {
      const rows = getDatabase().prepare('SELECT * FROM document_types ORDER BY name').all()
        .map((row: any) => ({ ...row, requires_approval: Boolean(row.requires_approval), requires_document: Boolean(row.requires_document), is_active: Boolean(row.is_active) }));
      sendSuccess(res, rows);
    } catch (error: any) { sendError(res, 'DOCUMENT_TYPES_ERROR', error.message, 500); }
  }

  static createDocumentType(req: Request, res: Response): void {
    try {
      const db = getDatabase();
      const id = uuidv4();
      db.prepare(`
        INSERT INTO document_types (type_id, name, code, description, requires_approval, requires_document, sla_days)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(id, req.body.name, String(req.body.code).toUpperCase(), req.body.description || null,
        req.body.requires_approval === false ? 0 : 1, req.body.requires_document === false ? 0 : 1, req.body.sla_days || 5);
      recordAuditLog(req.user!.userId, 'DOCUMENT_TYPE_CREATED', 'DOCUMENT_TYPE', id, req.ip, req.headers['user-agent']);
      sendSuccess(res, db.prepare('SELECT * FROM document_types WHERE type_id = ?').get(id), undefined, 201);
    } catch (error: any) { sendError(res, 'DOCUMENT_TYPE_CREATE_ERROR', error.message, 400); }
  }

  static updateDocumentType(req: Request, res: Response): void {
    try {
      const db = getDatabase();
      const existing = db.prepare('SELECT * FROM document_types WHERE type_id = ?').get(req.params.id) as any;
      if (!existing) { sendError(res, 'DOCUMENT_TYPE_NOT_FOUND', 'Document type was not found', 404); return; }
      db.prepare(`
        UPDATE document_types SET name = COALESCE(?, name), code = COALESCE(?, code), description = COALESCE(?, description),
          requires_approval = COALESCE(?, requires_approval), requires_document = COALESCE(?, requires_document),
          sla_days = COALESCE(?, sla_days), is_active = COALESCE(?, is_active) WHERE type_id = ?
      `).run(req.body.name ?? null, req.body.code ? String(req.body.code).toUpperCase() : null,
        req.body.description ?? null, req.body.requires_approval === undefined ? null : req.body.requires_approval ? 1 : 0,
        req.body.requires_document === undefined ? null : req.body.requires_document ? 1 : 0,
        req.body.sla_days ?? null, req.body.is_active === undefined ? null : req.body.is_active ? 1 : 0, existing.type_id);
      recordAuditLog(req.user!.userId, 'DOCUMENT_TYPE_UPDATED', 'DOCUMENT_TYPE', existing.type_id, req.ip, req.headers['user-agent']);
      sendSuccess(res, db.prepare('SELECT * FROM document_types WHERE type_id = ?').get(existing.type_id));
    } catch (error: any) { sendError(res, 'DOCUMENT_TYPE_UPDATE_ERROR', error.message, 400); }
  }

  static listTemplates(req: Request, res: Response): void {
    try {
      const rows = getDatabase().prepare(`
        SELECT t.*, dt.name AS document_type_name, dt.code AS document_type_code
        FROM document_templates t LEFT JOIN document_types dt ON dt.type_id = t.document_type_id
        ORDER BY t.name
      `).all().map((row: any) => ({ ...row, is_active: Boolean(row.is_active) }));
      sendSuccess(res, rows);
    } catch (error: any) { sendError(res, 'TEMPLATES_LIST_ERROR', error.message, 500); }
  }

  static createTemplate(req: Request, res: Response): void {
    try {
      const db = getDatabase();
      const id = uuidv4();
      db.prepare(`INSERT INTO document_templates (template_id, name, code, document_type_id, body_template) VALUES (?, ?, ?, ?, ?)`)
        .run(id, req.body.name, String(req.body.code).toUpperCase(), req.body.document_type_id, req.body.body_template);
      recordAuditLog(req.user!.userId, 'DOCUMENT_TEMPLATE_CREATED', 'DOCUMENT_TEMPLATE', id, req.ip, req.headers['user-agent']);
      sendSuccess(res, db.prepare('SELECT * FROM document_templates WHERE template_id = ?').get(id), undefined, 201);
    } catch (error: any) { sendError(res, 'TEMPLATE_CREATE_ERROR', error.message, 400); }
  }

  static updateTemplate(req: Request, res: Response): void {
    try {
      const db = getDatabase();
      const template = db.prepare('SELECT * FROM document_templates WHERE template_id = ?').get(req.params.id) as any;
      if (!template) { sendError(res, 'TEMPLATE_NOT_FOUND', 'Document template was not found', 404); return; }
      db.prepare(`
        UPDATE document_templates SET name = COALESCE(?, name), code = COALESCE(?, code),
          document_type_id = COALESCE(?, document_type_id), body_template = COALESCE(?, body_template),
          is_active = COALESCE(?, is_active) WHERE template_id = ?
      `).run(req.body.name ?? null, req.body.code ? String(req.body.code).toUpperCase() : null,
        req.body.document_type_id ?? null, req.body.body_template ?? null,
        req.body.is_active === undefined ? null : req.body.is_active ? 1 : 0, template.template_id);
      recordAuditLog(req.user!.userId, 'DOCUMENT_TEMPLATE_UPDATED', 'DOCUMENT_TEMPLATE', template.template_id, req.ip, req.headers['user-agent']);
      sendSuccess(res, db.prepare('SELECT * FROM document_templates WHERE template_id = ?').get(template.template_id));
    } catch (error: any) { sendError(res, 'TEMPLATE_UPDATE_ERROR', error.message, 400); }
  }
}
