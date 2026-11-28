import { z } from 'zod/v3';

const uuid = z.string().uuid();

export const requestIdParamSchema = z.object({ id: uuid }).strict();

export const listRequestsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(10),
  status: z.enum([
    'DRAFT', 'SUBMITTED', 'VALIDATING', 'NEEDS_CORRECTION', 'PENDING_DEPT_REVIEW',
    'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'GENERATING', 'READY', 'CLOSED', 'FAILED',
  ]).optional(),
  search: z.string().trim().max(100).optional(),
}).strict();

export const createRequestSchema = z.object({
  document_type_id: uuid,
  title: z.string().trim().min(3).max(200),
  purpose: z.string().trim().min(3).max(1500).optional().nullable(),
  priority: z.enum(['NORMAL', 'IMPORTANT', 'URGENT']).optional().default('NORMAL'),
  // Empty is valid for document types whose requires_document flag is false.
  document_ids: z.array(uuid).max(10).default([]),
}).strict();

export const resubmitRequestSchema = z.object({
  document_ids: z.array(uuid).max(10).default([]),
  remarks: z.string().trim().min(3).max(1000),
}).strict();

export const verificationSchema = z.object({
  remarks: z.string().trim().min(3).max(1000),
  faculty_user_id: uuid.optional().nullable(),
}).strict();

export const assignmentSchema = z.object({ faculty_user_id: uuid }).strict();
export const decisionSchema = z.object({ remarks: z.string().trim().min(3).max(1000) }).strict();
export const advanceWorkflowSchema = z.object({
  action: z.enum(['VERIFY', 'APPROVE', 'REJECT']),
  remarks: z.string().trim().min(3).max(1000),
  faculty_user_id: uuid.optional().nullable(),
}).strict();

export const automationListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  status: z.enum(['PENDING', 'RUNNING', 'RETRYING', 'COMPLETED', 'FAILED', 'CANCELLED']).optional(),
  bot_type: z.enum(['DOCUMENT_INTAKE', 'DOCUMENT_VERIFICATION', 'CERTIFICATE_GENERATION', 'NOTIFICATION', 'ARCHIVE', 'LEGACY_SYNC']).optional(),
}).strict();

export const botUpdateSchema = z.object({
  bot_name: z.string().trim().min(3).max(100).optional(),
  description: z.string().trim().max(500).optional().nullable(),
  is_active: z.boolean().optional(),
}).strict();

export const botRunSchema = z.object({
  request_id: uuid.optional().nullable(),
  document_id: uuid.optional().nullable(),
  payload: z.record(z.unknown()).optional().default({}),
  priority: z.number().int().min(1).max(10).optional().default(5),
}).strict();

export const leaveRequestSchema = z.object({
  leave_type: z.enum(['CASUAL', 'MEDICAL', 'DUTY', 'OTHER']).default('CASUAL'),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().trim().min(5).max(1500),
}).strict().refine((value) => value.end_date >= value.start_date, {
  message: 'End date must be on or after the start date', path: ['end_date'],
});

export const leaveDecisionSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  remarks: z.string().trim().min(3).max(1000),
}).strict();

export const profileUpdateSchema = z.object({
  semester: z.number().int().min(1).max(12).optional(),
  academic_year: z.string().trim().regex(/^\d{4}-\d{2,4}$/).optional(),
}).strict();
