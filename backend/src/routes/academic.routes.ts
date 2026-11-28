import { Router } from 'express';
import { z } from 'zod/v3';
import { AcademicController } from '../controllers/academic.controller';
import { authenticate } from '../middleware/auth.middleware';
import { requireRole } from '../middleware/rbac.middleware';
import { validate } from '../middleware/validate.middleware';
import { authenticatedIpLimiter, authenticatedUserLimiter } from '../middleware/rate-limit.middleware';
import { idParamSchema, optionalUuidSchema, uuidSchema } from '../schemas';

const courseBody = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(20).regex(/^[A-Za-z0-9_-]+$/),
  department_id: optionalUuidSchema,
  duration_years: z.number().int().min(1).max(10).optional().default(4),
}).strict();
const courseUpdate = courseBody.partial().extend({ is_active: z.boolean().optional() }).strict();
const studentProfile = z.object({
  enrollment_number: z.string().trim().min(4).max(50),
  course_id: uuidSchema.optional().nullable(),
  semester: z.number().int().min(1).max(12),
  academic_year: z.string().trim().regex(/^\d{4}-\d{2,4}$/),
}).strict();
const facultyProfile = z.object({
  employee_id: z.string().trim().min(2).max(50).optional(),
  designation: z.string().trim().min(2).max(100),
}).strict();
const documentTypeBody = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(40).regex(/^[A-Za-z0-9_-]+$/),
  description: z.string().trim().max(500).optional().nullable(),
  requires_approval: z.boolean().optional(),
  requires_document: z.boolean().optional(),
  sla_days: z.number().int().min(1).max(90).optional(),
}).strict();
const templateBody = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(40).regex(/^[A-Za-z0-9_-]+$/),
  document_type_id: uuidSchema,
  body_template: z.string().trim().min(20).max(5000),
}).strict();

const router = Router();
router.use(authenticate, authenticatedIpLimiter, authenticatedUserLimiter);
router.get('/courses', AcademicController.listCourses);
router.post('/courses', requireRole('SUPER_ADMIN', 'DEPT_ADMIN'), validate({ body: courseBody }), AcademicController.createCourse);
router.put('/courses/:id', requireRole('SUPER_ADMIN', 'DEPT_ADMIN'), validate({ params: idParamSchema, body: courseUpdate }), AcademicController.updateCourse);
router.get('/students', requireRole('SUPER_ADMIN', 'DEPT_ADMIN'), AcademicController.listStudents);
router.put('/students/:id/profile', requireRole('SUPER_ADMIN', 'DEPT_ADMIN'), validate({ params: idParamSchema, body: studentProfile }), AcademicController.upsertStudent);
router.get('/faculty', requireRole('SUPER_ADMIN', 'DEPT_ADMIN'), AcademicController.listFaculty);
router.put('/faculty/:id/profile', requireRole('SUPER_ADMIN', 'DEPT_ADMIN'), validate({ params: idParamSchema, body: facultyProfile }), AcademicController.upsertFaculty);
router.get('/document-types', requireRole('SUPER_ADMIN', 'DEPT_ADMIN'), AcademicController.listDocumentTypes);
router.post('/document-types', requireRole('SUPER_ADMIN'), validate({ body: documentTypeBody }), AcademicController.createDocumentType);
router.put('/document-types/:id', requireRole('SUPER_ADMIN'), validate({ params: idParamSchema, body: documentTypeBody.partial().extend({ is_active: z.boolean().optional() }).strict() }), AcademicController.updateDocumentType);
router.get('/templates', requireRole('SUPER_ADMIN'), AcademicController.listTemplates);
router.post('/templates', requireRole('SUPER_ADMIN'), validate({ body: templateBody }), AcademicController.createTemplate);
router.put('/templates/:id', requireRole('SUPER_ADMIN'), validate({ params: idParamSchema, body: templateBody.partial().extend({ is_active: z.boolean().optional() }).strict() }), AcademicController.updateTemplate);

export default router;
