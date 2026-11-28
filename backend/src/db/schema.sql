-- IUDWAS Database Schema (3rd Normal Form with Relational Integrity)

PRAGMA foreign_keys = ON;

-- 1. Departments Table
CREATE TABLE IF NOT EXISTS departments (
    department_id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    code TEXT NOT NULL UNIQUE,
    head_user_id TEXT,
    parent_dept_id TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (parent_dept_id) REFERENCES departments(department_id) ON DELETE SET NULL
);

-- 2. Users Table
CREATE TABLE IF NOT EXISTS users (
    user_id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('SUPER_ADMIN', 'DEPT_ADMIN', 'FACULTY', 'STUDENT')),
    department_id TEXT,
    employee_id TEXT UNIQUE,
    avatar_url TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    last_login TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE SET NULL
);

-- Circular FK for department head
-- (Handled in application / sqlite deferred constraint)

-- 3. Refresh Tokens & Sessions
CREATE TABLE IF NOT EXISTS refresh_tokens (
    token_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    revoked_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

-- 4. Document Categories
CREATE TABLE IF NOT EXISTS doc_categories (
    category_id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    code TEXT NOT NULL UNIQUE,
    color TEXT NOT NULL DEFAULT '#007AFF',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 5. Tags
CREATE TABLE IF NOT EXISTS tags (
    tag_id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    color TEXT NOT NULL DEFAULT '#5856D6',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 6. Documents
CREATE TABLE IF NOT EXISTS documents (
    document_id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_type TEXT NOT NULL CHECK(file_type IN ('pdf', 'docx', 'image', 'excel', 'other')),
    file_size INTEGER NOT NULL DEFAULT 0,
    mime_type TEXT NOT NULL,
    uploaded_by TEXT NOT NULL,
    department_id TEXT,
    category_id TEXT,
    document_type_id TEXT,
    file_hash TEXT,
    ocr_text TEXT,
    extraction_confidence REAL,
    verification_status TEXT NOT NULL DEFAULT 'PENDING',
    validation_details TEXT,
    processed_at TEXT,
    is_confidential INTEGER NOT NULL DEFAULT 0,
    version INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('draft', 'active', 'archived', 'deleted')),
    expires_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (uploaded_by) REFERENCES users(user_id) ON DELETE RESTRICT,
    FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE SET NULL,
    FOREIGN KEY (category_id) REFERENCES doc_categories(category_id) ON DELETE SET NULL
);

-- 7. Document Versions (Full history)
CREATE TABLE IF NOT EXISTS document_versions (
    version_id TEXT PRIMARY KEY,
    document_id TEXT NOT NULL,
    version_number INTEGER NOT NULL,
    file_path TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    uploaded_by TEXT NOT NULL,
    change_description TEXT NOT NULL DEFAULT 'Initial version',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (document_id) REFERENCES documents(document_id) ON DELETE CASCADE,
    FOREIGN KEY (uploaded_by) REFERENCES users(user_id) ON DELETE RESTRICT,
    UNIQUE(document_id, version_number)
);

-- 8. Document Tags Junction (Many-to-Many)
CREATE TABLE IF NOT EXISTS document_tags (
    document_id TEXT NOT NULL,
    tag_id TEXT NOT NULL,
    PRIMARY KEY (document_id, tag_id),
    FOREIGN KEY (document_id) REFERENCES documents(document_id) ON DELETE CASCADE,
    FOREIGN KEY (tag_id) REFERENCES tags(tag_id) ON DELETE CASCADE
);

-- Explicit per-user document sharing grants
CREATE TABLE IF NOT EXISTS document_shares (
    document_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    shared_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (document_id, user_id),
    FOREIGN KEY (document_id) REFERENCES documents(document_id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (shared_by) REFERENCES users(user_id) ON DELETE CASCADE
);

-- 9. Notifications Table
CREATE TABLE IF NOT EXISTS notifications (
    notification_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'in_app' CHECK(type IN ('email', 'in_app', 'sms')),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    priority TEXT NOT NULL DEFAULT 'NORMAL' CHECK(priority IN ('NORMAL', 'IMPORTANT', 'URGENT', 'ANNOUNCEMENT')),
    sender_id TEXT,
    sender_name TEXT,
    sender_role TEXT,
    sender_department_name TEXT,
    sender_avatar_url TEXT,
    sender_signature TEXT,
    related_resource_type TEXT,
    related_resource_id TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (sender_id) REFERENCES users(user_id) ON DELETE SET NULL
);

-- 10. Audit Logs (Immutable Security Log)
CREATE TABLE IF NOT EXISTS audit_logs (
    log_id TEXT PRIMARY KEY,
    user_id TEXT,
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id TEXT,
    ip_address TEXT,
    user_agent TEXT,
    metadata TEXT, -- JSON string
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE SET NULL
);

-- 11. System Settings
CREATE TABLE IF NOT EXISTS system_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    description TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_dept ON users(department_id);
CREATE INDEX IF NOT EXISTS idx_documents_uploader ON documents(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_documents_dept ON documents(department_id);
CREATE INDEX IF NOT EXISTS idx_documents_category ON documents(category_id);
CREATE INDEX IF NOT EXISTS idx_documents_status ON documents(status);
CREATE INDEX IF NOT EXISTS idx_document_shares_user ON document_shares(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at);

-- ═══════════════════════════════════════════════════════════════════════════
-- IU-DWAS ACADEMIC + WORKFLOW + RPA DOMAIN
-- (added in schema v2 — keeps legacy document vault tables intact)
-- ═══════════════════════════════════════════════════════════════════════════

-- 12. Academic Courses
CREATE TABLE IF NOT EXISTS courses (
    course_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    code TEXT NOT NULL UNIQUE,
    department_id TEXT,
    duration_years INTEGER NOT NULL DEFAULT 4,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE SET NULL
);

-- 13. Student Academic Profiles
CREATE TABLE IF NOT EXISTS students (
    student_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE,
    enrollment_number TEXT NOT NULL UNIQUE,
    department_id TEXT,
    course_id TEXT,
    semester INTEGER NOT NULL DEFAULT 1,
    academic_year TEXT NOT NULL DEFAULT '2026-27',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE SET NULL,
    FOREIGN KEY (course_id) REFERENCES courses(course_id) ON DELETE SET NULL
);

-- 14. Faculty Employment Profiles
CREATE TABLE IF NOT EXISTS faculty (
    faculty_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE,
    employee_id TEXT NOT NULL,
    department_id TEXT,
    designation TEXT NOT NULL DEFAULT 'Assistant Professor',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE SET NULL
);

-- 15. Document / Certificate Types
CREATE TABLE IF NOT EXISTS document_types (
    type_id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    code TEXT NOT NULL UNIQUE,
    description TEXT,
    requires_approval INTEGER NOT NULL DEFAULT 1,
    requires_document INTEGER NOT NULL DEFAULT 1,
    sla_days INTEGER NOT NULL DEFAULT 5,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 16. Student / Faculty Document Requests
CREATE TABLE IF NOT EXISTS document_requests (
    request_id TEXT PRIMARY KEY,
    request_number TEXT NOT NULL UNIQUE,
    requester_id TEXT NOT NULL,
    document_type_id TEXT NOT NULL,
    department_id TEXT,
    title TEXT NOT NULL,
    purpose TEXT,
    priority TEXT NOT NULL DEFAULT 'NORMAL' CHECK(priority IN ('NORMAL', 'IMPORTANT', 'URGENT')),
    status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT', 'SUBMITTED', 'VALIDATING', 'NEEDS_CORRECTION', 'PENDING_DEPT_REVIEW', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'GENERATING', 'READY', 'CLOSED', 'FAILED')),
    current_stage TEXT NOT NULL DEFAULT 'SUBMISSION' CHECK(current_stage IN ('SUBMISSION', 'DEPT_VERIFICATION', 'FACULTY_APPROVAL', 'CERTIFICATE', 'COMPLETED')),
    assigned_to TEXT,
    due_at TEXT,
    submitted_at TEXT,
    completed_at TEXT,
    rejection_reason TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (requester_id) REFERENCES users(user_id) ON DELETE RESTRICT,
    FOREIGN KEY (document_type_id) REFERENCES document_types(type_id) ON DELETE RESTRICT,
    FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE SET NULL,
    FOREIGN KEY (assigned_to) REFERENCES users(user_id) ON DELETE SET NULL
);

-- 17. Request ↔ Supporting Documents (many-to-many)
CREATE TABLE IF NOT EXISTS request_documents (
    request_id TEXT NOT NULL,
    document_id TEXT NOT NULL,
    attached_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (request_id, document_id),
    FOREIGN KEY (request_id) REFERENCES document_requests(request_id) ON DELETE CASCADE,
    FOREIGN KEY (document_id) REFERENCES documents(document_id) ON DELETE CASCADE
);

-- 18. Workflow Instances (one per request)
CREATE TABLE IF NOT EXISTS workflow_instances (
    instance_id TEXT PRIMARY KEY,
    request_id TEXT NOT NULL UNIQUE,
    workflow_key TEXT NOT NULL DEFAULT 'STANDARD_CERTIFICATE',
    status TEXT NOT NULL DEFAULT 'RUNNING' CHECK(status IN ('RUNNING', 'COMPLETED', 'REJECTED', 'CANCELLED')),
    current_stage TEXT,
    started_at TEXT NOT NULL DEFAULT (datetime('now')),
    completed_at TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (request_id) REFERENCES document_requests(request_id) ON DELETE CASCADE
);

-- 19. Approval Steps (ordered stage assignments + decisions)
CREATE TABLE IF NOT EXISTS approval_steps (
    step_id TEXT PRIMARY KEY,
    request_id TEXT NOT NULL,
    step_order INTEGER NOT NULL,
    step_name TEXT NOT NULL,
    stage TEXT NOT NULL CHECK(stage IN ('DEPT_VERIFICATION', 'FACULTY_APPROVAL')),
    assigned_role TEXT NOT NULL CHECK(assigned_role IN ('SUPER_ADMIN', 'DEPT_ADMIN', 'FACULTY', 'STUDENT')),
    assigned_user_id TEXT,
    decision TEXT NOT NULL DEFAULT 'PENDING' CHECK(decision IN ('PENDING', 'APPROVED', 'REJECTED', 'SKIPPED')),
    remarks TEXT,
    decided_by TEXT,
    decided_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(request_id, step_order),
    FOREIGN KEY (request_id) REFERENCES document_requests(request_id) ON DELETE CASCADE,
    FOREIGN KEY (assigned_user_id) REFERENCES users(user_id) ON DELETE SET NULL,
    FOREIGN KEY (decided_by) REFERENCES users(user_id) ON DELETE SET NULL
);

-- 20. Approval History (immutable manual and automated decision ledger)
CREATE TABLE IF NOT EXISTS approval_history (
    history_id TEXT PRIMARY KEY,
    request_id TEXT NOT NULL,
    actor_id TEXT,
    action TEXT NOT NULL,
    stage TEXT,
    remarks TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (request_id) REFERENCES document_requests(request_id) ON DELETE CASCADE,
    FOREIGN KEY (actor_id) REFERENCES users(user_id) ON DELETE SET NULL
);

-- 21. Certificate Templates
CREATE TABLE IF NOT EXISTS document_templates (
    template_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    code TEXT NOT NULL UNIQUE,
    document_type_id TEXT,
    body_template TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (document_type_id) REFERENCES document_types(type_id) ON DELETE CASCADE
);

-- 22. RPA Bot Registry
CREATE TABLE IF NOT EXISTS automation_bots (
    bot_id TEXT PRIMARY KEY,
    bot_name TEXT NOT NULL UNIQUE,
    bot_type TEXT NOT NULL UNIQUE CHECK(bot_type IN ('DOCUMENT_INTAKE', 'DOCUMENT_VERIFICATION', 'CERTIFICATE_GENERATION', 'NOTIFICATION', 'ARCHIVE', 'LEGACY_SYNC')),
    description TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 23. Durable RPA Job Queue
CREATE TABLE IF NOT EXISTS automation_jobs (
    job_id TEXT PRIMARY KEY,
    bot_id TEXT NOT NULL,
    request_id TEXT,
    document_id TEXT,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'RUNNING', 'RETRYING', 'COMPLETED', 'FAILED', 'CANCELLED')),
    priority INTEGER NOT NULL DEFAULT 5,
    attempts INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 3,
    idempotency_key TEXT NOT NULL UNIQUE,
    payload TEXT,
    scheduled_at TEXT NOT NULL DEFAULT (datetime('now')),
    started_at TEXT,
    completed_at TEXT,
    last_error TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (bot_id) REFERENCES automation_bots(bot_id) ON DELETE RESTRICT,
    FOREIGN KEY (request_id) REFERENCES document_requests(request_id) ON DELETE CASCADE,
    FOREIGN KEY (document_id) REFERENCES documents(document_id) ON DELETE CASCADE
);

-- 24. Individual Bot Execution Runs
CREATE TABLE IF NOT EXISTS bot_runs (
    run_id TEXT PRIMARY KEY,
    job_id TEXT NOT NULL,
    execution_status TEXT NOT NULL DEFAULT 'RUNNING' CHECK(execution_status IN ('RUNNING', 'SUCCESS', 'FAILED')),
    start_time TEXT NOT NULL DEFAULT (datetime('now')),
    end_time TEXT,
    error_message TEXT,
    execution_duration_ms INTEGER,
    logs TEXT,
    FOREIGN KEY (job_id) REFERENCES automation_jobs(job_id) ON DELETE CASCADE
);

-- 25. Generated Certificates / Official PDFs
CREATE TABLE IF NOT EXISTS generated_documents (
    generated_id TEXT PRIMARY KEY,
    request_id TEXT NOT NULL,
    document_number TEXT NOT NULL UNIQUE,
    file_path TEXT NOT NULL,
    file_name TEXT NOT NULL,
    verification_code TEXT NOT NULL UNIQUE,
    generated_by TEXT,
    generated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (request_id) REFERENCES document_requests(request_id) ON DELETE CASCADE,
    FOREIGN KEY (generated_by) REFERENCES users(user_id) ON DELETE SET NULL
);

-- 26. Faculty Leave Requests
CREATE TABLE IF NOT EXISTS leave_requests (
    leave_id TEXT PRIMARY KEY,
    request_number TEXT NOT NULL UNIQUE,
    faculty_id TEXT NOT NULL,
    department_id TEXT,
    leave_type TEXT NOT NULL DEFAULT 'CASUAL',
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
    remarks TEXT,
    decided_by TEXT,
    decided_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (faculty_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE SET NULL,
    FOREIGN KEY (decided_by) REFERENCES users(user_id) ON DELETE SET NULL
);

-- Domain indexes
CREATE INDEX IF NOT EXISTS idx_students_user ON students(user_id);
CREATE INDEX IF NOT EXISTS idx_students_dept ON students(department_id);
CREATE INDEX IF NOT EXISTS idx_faculty_user ON faculty(user_id);
CREATE INDEX IF NOT EXISTS idx_requests_requester ON document_requests(requester_id);
CREATE INDEX IF NOT EXISTS idx_requests_department ON document_requests(department_id);
CREATE INDEX IF NOT EXISTS idx_requests_status ON document_requests(status);
CREATE INDEX IF NOT EXISTS idx_requests_number ON document_requests(request_number);
CREATE INDEX IF NOT EXISTS idx_request_docs_doc ON request_documents(document_id);
CREATE INDEX IF NOT EXISTS idx_steps_request ON approval_steps(request_id);
CREATE INDEX IF NOT EXISTS idx_steps_assigned ON approval_steps(assigned_user_id);
CREATE INDEX IF NOT EXISTS idx_history_request ON approval_history(request_id);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON automation_jobs(status);
CREATE INDEX IF NOT EXISTS idx_jobs_request ON automation_jobs(request_id);
CREATE INDEX IF NOT EXISTS idx_jobs_bot ON automation_jobs(bot_id);
CREATE INDEX IF NOT EXISTS idx_runs_job ON bot_runs(job_id);
CREATE INDEX IF NOT EXISTS idx_generated_request ON generated_documents(request_id);
CREATE INDEX IF NOT EXISTS idx_generated_code ON generated_documents(verification_code);
CREATE INDEX IF NOT EXISTS idx_leave_faculty ON leave_requests(faculty_id);
CREATE INDEX IF NOT EXISTS idx_leave_dept ON leave_requests(department_id);
