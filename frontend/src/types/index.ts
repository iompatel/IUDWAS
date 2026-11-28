export type UserRole = 'SUPER_ADMIN' | 'DEPT_ADMIN' | 'FACULTY' | 'STUDENT';

export interface User {
  user_id: string;
  email: string;
  full_name: string;
  role: UserRole;
  department_id: string | null;
  department_name?: string;
  department_code?: string;
  employee_id: string | null;
  avatar_url?: string | null;
  is_active: boolean;
  last_login?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface Department {
  department_id: string;
  name: string;
  code: string;
  head_user_id: string | null;
  head_user_name?: string;
  head_user_email?: string;
  parent_dept_id: string | null;
  parent_dept_name?: string;
  is_active: boolean;
  created_at: string;
  user_count?: number;
  document_count?: number;
}

export interface Tag {
  tag_id: string;
  name: string;
  color: string;
  document_count?: number;
}

export interface DocCategory {
  category_id: string;
  name: string;
  code: string;
  color: string;
  is_active: boolean;
  document_count?: number;
}

export interface DocumentVersion {
  version_id: string;
  document_id: string;
  version_number: number;
  file_path: string;
  file_name: string;
  file_size: number;
  uploaded_by: string;
  uploader_name?: string;
  change_description: string;
  created_at: string;
}

export interface DocumentItem {
  document_id: string;
  title: string;
  file_path: string;
  file_name: string;
  file_type: 'pdf' | 'docx' | 'image' | 'excel' | 'other';
  file_size: number;
  mime_type: string;
  uploaded_by: string;
  uploader_name?: string;
  uploader_email?: string;
  department_id: string | null;
  department_name?: string;
  category_id: string | null;
  category_name?: string;
  category_color?: string;
  ocr_text: string | null;
  file_hash?: string | null;
  document_type_id?: string | null;
  extraction_confidence?: number | null;
  verification_status?: 'PENDING' | 'EXTRACTED' | 'VALIDATED' | 'MANUAL_REVIEW_REQUIRED' | 'READY_FOR_HUMAN_REVIEW' | 'CORRECTION_REQUIRED' | string;
  validation_details?: any;
  processed_at?: string | null;
  automation_job_id?: string;
  is_confidential: boolean;
  version: number;
  status: 'draft' | 'active' | 'archived' | 'deleted';
  created_at: string;
  updated_at: string;
  tags?: Tag[];
  versions?: DocumentVersion[];
}

export type NotificationPriority = 'NORMAL' | 'IMPORTANT' | 'URGENT' | 'ANNOUNCEMENT';

export interface NotificationItem {
  notification_id: string;
  user_id: string;
  type: 'email' | 'in_app' | 'sms';
  title: string;
  message: string;
  is_read: boolean;
  priority?: NotificationPriority;
  sender_id?: string | null;
  sender_name?: string | null;
  sender_role?: string | null;
  sender_department_name?: string | null;
  sender_avatar_url?: string | null;
  sender_signature?: string | null;
  related_resource_type: string | null;
  related_resource_id: string | null;
  created_at: string;
}

export interface AuditLogItem {
  log_id: string;
  user_id: string | null;
  user_name?: string;
  user_email?: string;
  user_role?: string;
  action: string;
  resource_type: string;
  resource_id: string | null;
  ip_address: string | null;
  user_agent: string | null;
  details?: any;
  metadata?: any;
  created_at: string;
}

export type AuditLog = AuditLogItem;

export type RequestStatus =
  | 'DRAFT' | 'SUBMITTED' | 'VALIDATING' | 'NEEDS_CORRECTION'
  | 'PENDING_DEPT_REVIEW' | 'PENDING_APPROVAL' | 'APPROVED'
  | 'REJECTED' | 'GENERATING' | 'READY' | 'CLOSED' | 'FAILED';

export type RequestStage = 'SUBMISSION' | 'DEPT_VERIFICATION' | 'FACULTY_APPROVAL' | 'CERTIFICATE' | 'COMPLETED';
export type AutomationJobStatus = 'PENDING' | 'RUNNING' | 'RETRYING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
export type BotType = 'DOCUMENT_INTAKE' | 'DOCUMENT_VERIFICATION' | 'CERTIFICATE_GENERATION' | 'NOTIFICATION' | 'ARCHIVE' | 'LEGACY_SYNC';

export interface DocumentTypeDefinition {
  type_id: string;
  name: string;
  code: string;
  description: string | null;
  requires_approval: boolean;
  requires_document: boolean;
  sla_days: number;
  is_active: boolean;
}

export interface ApprovalStep {
  step_id: string;
  request_id: string;
  step_order: number;
  step_name: string;
  stage: 'DEPT_VERIFICATION' | 'FACULTY_APPROVAL';
  assigned_role: UserRole;
  assigned_user_id: string | null;
  assigned_user_name?: string | null;
  decision: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SKIPPED';
  remarks: string | null;
  decided_by: string | null;
  decided_by_name?: string | null;
  decided_at: string | null;
  created_at: string;
}

export interface ApprovalHistoryItem {
  history_id: string;
  request_id: string;
  actor_id: string | null;
  actor_name?: string | null;
  actor_role?: UserRole | null;
  action: string;
  stage: RequestStage | string;
  remarks: string | null;
  created_at: string;
}

export interface RequestDocument {
  document_id: string;
  title: string;
  file_name: string;
  file_type: string;
  file_size: number;
  verification_status: string;
  extraction_confidence: number | null;
  validation_details?: any;
  created_at: string;
}

export interface DocumentRequest {
  request_id: string;
  request_number: string;
  requester_id: string;
  requester_name?: string;
  requester_email?: string;
  document_type_id: string;
  document_type_name?: string;
  document_type_code?: string;
  requires_document?: boolean;
  department_id: string | null;
  department_name?: string;
  title: string;
  purpose: string | null;
  priority: 'NORMAL' | 'IMPORTANT' | 'URGENT';
  status: RequestStatus;
  current_stage: RequestStage;
  assigned_to: string | null;
  assigned_to_name?: string | null;
  due_at: string | null;
  submitted_at: string | null;
  completed_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
  documents?: RequestDocument[];
  steps?: ApprovalStep[];
  history?: ApprovalHistoryItem[];
  generated_id?: string | null;
  document_number?: string | null;
  verification_code?: string | null;
  generated_at?: string | null;
}

export interface AutomationBot {
  bot_id: string;
  bot_name: string;
  bot_type: BotType;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  total_jobs?: number;
  running_jobs?: number;
  completed_jobs?: number;
  failed_jobs?: number;
  avg_duration_ms?: number | null;
}

export interface AutomationJob {
  job_id: string;
  bot_id: string;
  bot_name?: string;
  bot_type?: BotType;
  request_id: string | null;
  request_number?: string | null;
  document_id: string | null;
  document_title?: string | null;
  status: AutomationJobStatus;
  priority: number;
  attempts: number;
  max_attempts: number;
  idempotency_key: string;
  payload?: any;
  scheduled_at: string;
  started_at: string | null;
  completed_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
  runs?: BotRun[];
}

export interface BotRun {
  run_id: string;
  job_id: string;
  bot_name?: string;
  bot_type?: BotType;
  execution_status: 'RUNNING' | 'SUCCESS' | 'FAILED';
  start_time: string;
  end_time: string | null;
  error_message: string | null;
  execution_duration_ms: number | null;
  logs?: string[];
}

export interface StudentProfile {
  student_id: string;
  user_id: string;
  full_name: string;
  email: string;
  enrollment_number: string;
  department_id: string;
  department_name: string;
  course_id: string | null;
  course_name: string | null;
  course_code: string | null;
  semester: number;
  academic_year: string;
}

export interface FacultyProfile {
  faculty_id: string;
  user_id: string;
  full_name: string;
  email: string;
  employee_id: string;
  department_id: string;
  department_name: string;
  designation: string;
  pending_assignments?: number;
}

export interface LeaveRequest {
  leave_id: string;
  request_number: string;
  faculty_id: string;
  faculty_name?: string;
  department_id: string | null;
  department_name?: string;
  leave_type: 'CASUAL' | 'MEDICAL' | 'DUTY' | 'OTHER';
  start_date: string;
  end_date: string;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  remarks: string | null;
  decided_by_name?: string | null;
  created_at: string;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
    [key: string]: any;
  };
  error?: {
    code: string;
    message: string;
    statusCode: number;
    details?: any;
  };
  timestamp: string;
}
