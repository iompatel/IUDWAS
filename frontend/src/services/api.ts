/**
 * ============================================================================
 * MODULE: Frontend Universal API Client Service (api.ts)
 * ============================================================================
 * 
 * ROLE & PURPOSE:
 * Centralized, strongly-typed HTTP service connecting frontend components to the
 * `/api/v1` RESTful backend gateway. Encapsulates automatic JWT header attachment,
 * transparent 401 token refresh queueing, error classification, and resource namespaces.
 * 
 * WHAT THIS MODULE DOES:
 * 1. `apiRequest<T>()`:
 *    - Uses secure HttpOnly session cookies (`credentials: include`).
 *    - Handles multipart FormData vs application/json headers.
 *    - Intercepts 401 Token Expired errors and coordinates non-blocking token
 *      refresh subscriber queues before replaying original failed requests.
 * 2. API Domain Namespaces:
 *    - `api.auth`: Login, register, profile updates, avatar photo uploads, password resets.
 *    - `api.users`: Admin user list, creation, editing, password reset, deactivation.
 *    - `api.departments`: Department listing, CRUD, chair assignment.
 *    - `api.documents`: Document uploads, version control, soft deletes, sharing.
 *    - `api.categories` & `api.tags`: Document classification taxonomies.
 *    - `api.notifications`: Real-time notices and digitally signed announcements.
 *    - `api.audit`: Compliance logs and IP access records.
 *    - `api.analytics`: Administrative KPI statistics and user workspace metrics.
 *    - `api.system`: Health checks and system settings.
 *    - `api.ai`: OCR extraction, document classifier, summarizer, semantic search, chat.
 * ============================================================================
 */

/**
 * Build a URL query string while dropping empty/undefined params. Prevents
 * "search=undefined&category_id=undefined" requests (which the backend
 * correctly rejects with 400) whenever a page's filters are cleared.
 */
const qs = (params: any = {}): string => {
  const clean: Record<string, string> = {};
  Object.entries(params ?? {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      clean[key] = String(value);
    }
  });
  return new URLSearchParams(clean).toString();
};


import {
  ApiResponse, User, Department, DocumentItem, DocumentVersion, DocCategory, Tag,
  NotificationItem, AuditLogItem, DocumentTypeDefinition, DocumentRequest,
  AutomationBot, AutomationJob, BotRun, StudentProfile, FacultyProfile, LeaveRequest,
} from '../types';

const API_BASE = '/api/v1';

export class ApiError extends Error {
  code: string;
  statusCode: number;
  details?: any;

  constructor(message: string, code = 'API_ERROR', statusCode = 500, details?: any) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

let isRefreshing = false;
// Callbacks waiting for an in-flight refresh. Called with a token on success,
// or `null` when the refresh fails so waiters can reject instead of hanging.
let refreshSubscribers: ((token: string | null) => void)[] = [];

/**
 * Reason the last refresh attempt failed. Distinguishes a genuinely expired
 * session (401/403 from /auth/refresh) from a transient failure such as rate
 * limiting (429), a server error (5xx), or a network drop. A transient failure
 * must NEVER log the user out or trigger a redirect — that was the source of
 * the login-page reload loop.
 */
let refreshFailureReason: 'expired' | 'transient' = 'transient';

/** Broadcast when the server confirms the session is genuinely dead. */
export const SESSION_EXPIRED_EVENT = 'iudwas:session-expired';

/** Auth endpoints must never trigger the refresh flow (they are the flow). */
const AUTH_ENDPOINTS = [
  '/auth/login',
  '/auth/register',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/refresh',
  '/auth/logout',
];
const isAuthEndpoint = (endpoint: string): boolean =>
  AUTH_ENDPOINTS.some((path) => endpoint.includes(path));

/** Public pages where there is no session to protect or refresh. */
const isPublicAuthPage = (): boolean =>
  ['/login', '/register', '/forgot-password', '/reset-password'].includes(
    window.location.pathname
  );

/**
 * Clear local session state without reloading the document. React routing
 * (ProtectedRoute in App.tsx) reacts to the cleared user and performs a
 * client-side navigation, so the page is never re-mounted in a loop.
 */
function notifySessionExpired(): void {
  localStorage.removeItem('iudwas_user');
  window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
}

function subscribeTokenRefresh(cb: (token: string | null) => void) {
  refreshSubscribers.push(cb);
}

function onRefreshed(token: string | null) {
  refreshSubscribers.forEach(cb => cb(token));
  refreshSubscribers = [];
}

export async function apiRequest<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<{ data: T; meta?: any }> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> || {}),
  };

  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const url = `${API_BASE}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

  try {
    let response = await fetch(url, { ...options, headers, credentials: 'include' });

    // Handle 401 & Token Refresh. Auth endpoints never enter this flow —
    // a 401 from login/register/password-reset is a normal credential error.
    if (response.status === 401 && !isAuthEndpoint(endpoint)) {
      {
        if (!isRefreshing) {
          // This request initiates the refresh cycle.
          isRefreshing = true;
          let newToken: string | null = null;
          let refreshStatus = 0;
          try {
            const refreshRes = await fetch(`${API_BASE}/auth/refresh`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({}),
            });
            refreshStatus = refreshRes.status;
            const refreshJson: ApiResponse<{ accessToken: string; refreshToken: string }> =
              await refreshRes.json().catch(() => null as any);
            if (refreshRes.ok && refreshJson && refreshJson.success && refreshJson.data) {
              newToken = refreshJson.data.accessToken || 'cookie-session';
            }
          } catch {
            // Network failure — treated as transient below.
          } finally {
            isRefreshing = false;
          }

          if (newToken) {
            // Wake up every queued waiter, then replay THIS request directly
            // (falling through to the normal request below would leave the
            // initiator subscribed to an already-empty queue, hanging forever).
            onRefreshed(newToken);
            response = await fetch(url, { ...options, headers, credentials: 'include' });
          } else if (refreshStatus === 401 || refreshStatus === 403) {
            // The server explicitly rejected the refresh cookie: the session
            // is genuinely expired. Clear state via a React-friendly event —
            // never reload the page (that caused the /login reload loop).
            refreshFailureReason = 'expired';
            onRefreshed(null);
            notifySessionExpired();
            throw new ApiError('Session expired. Please log in again.', 'SESSION_EXPIRED', 401);
          } else {
            // Transient failure (429 rate limit, 5xx, offline). Keep the
            // cached session intact; the caller can retry in a moment.
            refreshFailureReason = 'transient';
            onRefreshed(null);
            throw new ApiError(
              'Could not verify your session right now. Please retry in a moment.',
              'SESSION_REFRESH_UNAVAILABLE',
              refreshStatus || 0
            );
          }
        } else {
          // Another request is already refreshing; wait, then replay this one.
          return new Promise((resolve, reject) => {
            subscribeTokenRefresh(async (newToken) => {
              try {
                if (!newToken) {
                  reject(
                    refreshFailureReason === 'expired'
                      ? new ApiError('Session expired. Please log in again.', 'SESSION_EXPIRED', 401)
                      : new ApiError(
                          'Could not verify your session right now. Please retry in a moment.',
                          'SESSION_REFRESH_UNAVAILABLE',
                          0
                        )
                  );
                  return;
                }
                const retryRes = await fetch(url, { ...options, headers, credentials: 'include' });
                const retryJson: ApiResponse<T> = await retryRes.json();
                if (!retryJson.success) {
                  reject(new ApiError(retryJson.error?.message || 'Request failed', retryJson.error?.code, retryJson.error?.statusCode));
                } else {
                  resolve({ data: retryJson.data as T, meta: retryJson.meta });
                }
              } catch (err) {
                reject(err);
              }
            });
          });
        }
      }
    }

    const json: ApiResponse<T> = await response.json();

    if (!json.success || !response.ok) {
      throw new ApiError(
        json.error?.message || 'An error occurred while communicating with server',
        json.error?.code || 'UNKNOWN_ERROR',
        json.error?.statusCode || response.status,
        json.error?.details
      );
    }

    return { data: json.data as T, meta: json.meta };
  } catch (err: any) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(err.message || 'Network connection failed', 'NETWORK_ERROR', 0);
  }
}

// Authenticated binary download/export helper.
// Plain `<a href>` navigation cannot attach the Authorization header, so all
// protected downloads (documents, versions, CSV exports) must go through a
// fetch + blob flow.
export async function downloadWithAuth(
  endpoint: string,
  filename: string
): Promise<void> {
  const url = `${API_BASE}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
  const res = await fetch(url, {
    credentials: 'include',
  });

  if (!res.ok) {
    let message = 'Download failed';
    try {
      const json = await res.json();
      message = json.error?.message || message;
    } catch {
      // Non-JSON error body — keep default message
    }
    throw new ApiError(message, 'DOWNLOAD_FAILED', res.status);
  }

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Revoke after the browser has had a chance to start the download.
  setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
}

// API Services
export const api = {
  // Auth
  auth: {
    login: (credentials: { email: string; password: string }) =>
      apiRequest<{ user: User; accessToken?: string; refreshToken?: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(credentials),
      }),
    register: (data: { email: string; password: string; full_name: string; role?: string; department_id?: string; employee_id?: string }) =>
      apiRequest<{ user: User; accessToken?: string; refreshToken?: string }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    me: () => apiRequest<{ user: User }>('/auth/me'),
    logout: (refreshToken?: string) =>
      apiRequest('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      }),
    forgotPassword: (email: string) =>
      apiRequest('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      }),
    resetPassword: (email: string, new_password: string, reset_token: string) =>
      apiRequest('/auth/reset-password', {
        method: 'PUT',
        body: JSON.stringify({ email, new_password, reset_token }),
      }),
    uploadAvatar: (formData: FormData) =>
      apiRequest<{ message: string; avatar_url: string; user: User }>('/auth/avatar', {
        method: 'POST',
        body: formData,
      }),
    deleteAvatar: () =>
      apiRequest<{ message: string; user: User }>('/auth/avatar', {
        method: 'DELETE',
      }),
    updateProfile: (data: { full_name?: string; email?: string }) =>
      apiRequest<{ message: string; user: User }>('/auth/profile', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    changePassword: (data: { current_password: string; new_password: string }) =>
      apiRequest<{ message: string }>('/auth/change-password', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  },

  // Users CRUD
  users: {
    list: (params: { page?: number; limit?: number; search?: string; role?: string; department_id?: string; status?: string; sortBy?: string; sortOrder?: string } = {}) => {
      const q = qs(params);
      return apiRequest<User[]>(`/users?${q}`);
    },
    get: (id: string) => apiRequest<User>(`/users/${id}`),
    create: (data: any) =>
      apiRequest<User>('/users', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: any) =>
      apiRequest<User>(`/users/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    uploadAvatar: (userId: string, formData: FormData) =>
      apiRequest<{ message: string; avatar_url: string; user: User }>(`/users/${userId}/avatar`, {
        method: 'POST',
        body: formData,
      }),
    toggleStatus: (id: string) =>
      apiRequest<{ user_id: string; is_active: boolean; message: string }>(`/users/${id}/toggle-status`, {
        method: 'PATCH',
      }),
    resetPassword: (id: string, new_password: string) =>
      apiRequest(`/users/${id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ new_password }),
      }),
    delete: (id: string) =>
      apiRequest(`/users/${id}`, {
        method: 'DELETE',
      }),
  },

  // Departments CRUD
  departments: {
    publicList: () => apiRequest<Department[]>('/departments/public'),
    list: () => apiRequest<Department[]>('/departments'),
    get: (id: string) => apiRequest<Department>(`/departments/${id}`),
    create: (data: any) =>
      apiRequest<Department>('/departments', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: any) =>
      apiRequest<Department>(`/departments/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      apiRequest(`/departments/${id}`, {
        method: 'DELETE',
      }),
  },

  // Documents CRUD & Versions
  documents: {
    list: (params: { page?: number; limit?: number; search?: string; category_id?: string; department_id?: string; status?: string; uploaded_by?: string; sortBy?: string; sortOrder?: string } = {}) => {
      const q = qs(params);
      return apiRequest<DocumentItem[]>(`/documents?${q}`);
    },
    get: (id: string) => apiRequest<DocumentItem>(`/documents/${id}`),
    upload: (formData: FormData) =>
      apiRequest<DocumentItem>('/documents/upload', {
        method: 'POST',
        body: formData,
      }),
    update: (id: string, data: any) =>
      apiRequest<DocumentItem>(`/documents/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    uploadVersion: (id: string, formData: FormData) =>
      apiRequest<DocumentItem>(`/documents/${id}/version`, {
        method: 'POST',
        body: formData,
      }),
    getVersions: (id: string) => apiRequest<DocumentVersion[]>(`/documents/${id}/versions`),
    delete: (id: string) =>
      apiRequest(`/documents/${id}`, {
        method: 'DELETE',
      }),
    share: (id: string, data: { recipient_email: string; message?: string }) =>
      apiRequest(`/documents/${id}/share`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  },

  // Categories & Tags
  categories: {
    list: () => apiRequest<DocCategory[]>('/categories'),
    create: (data: any) => apiRequest<DocCategory>('/categories', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: any) => apiRequest<DocCategory>(`/categories/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => apiRequest(`/categories/${id}`, { method: 'DELETE' }),
  },
  tags: {
    list: () => apiRequest<Tag[]>('/tags'),
    create: (data: any) => apiRequest<Tag>('/tags', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: any) => apiRequest<Tag>(`/tags/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => apiRequest(`/tags/${id}`, { method: 'DELETE' }),
  },

  // Notifications
  notifications: {
    list: (params: { page?: number; limit?: number; unread?: boolean } = {}) => {
      const q = qs(params);
      return apiRequest<NotificationItem[]>(`/notifications?${q}`);
    },
    unreadCount: () => apiRequest<{ unread_count: number }>('/notifications/unread-count'),
    markRead: (id: string) => apiRequest(`/notifications/${id}/read`, { method: 'PATCH' }),
    markAllRead: () => apiRequest('/notifications/mark-all-read', { method: 'PATCH' }),
    send: (data: {
      title: string;
      message: string;
      type?: 'in_app' | 'email' | 'sms';
      priority?: 'NORMAL' | 'IMPORTANT' | 'URGENT' | 'ANNOUNCEMENT';
      target_type: 'ALL' | 'DEPARTMENT' | 'ROLE' | 'USER';
      target_department_id?: string | null;
      target_role?: string | null;
      target_user_id?: string | null;
      confirm_signature?: boolean;
    }) =>
      apiRequest<{
        message: string;
        recipients_count: number;
        signature: string;
        signed_by: string;
        role: string;
        department: string;
        timestamp: string;
      }>('/notifications', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  },

  // Analytics
  analytics: {
    adminMetrics: () => apiRequest<any>('/analytics/admin'),
    userMetrics: () => apiRequest<any>('/analytics/user'),
  },

  // Audit Logs
  audit: {
    list: (params: { page?: number; limit?: number; action?: string; resource_type?: string; user_id?: string; search?: string } = {}) => {
      const q = qs(params);
      return apiRequest<AuditLogItem[]>(`/audit?${q}`);
    },
    get: (id: string) => apiRequest<AuditLogItem>(`/audit/${id}`),
  },

  // System Health & Settings
  system: {
    health: () => apiRequest<any>('/system/health'),
    getSettings: () => apiRequest<{ settings: Record<string, string>; raw: any[] }>('/system/settings'),
    updateSettings: (settings: Record<string, string>) =>
      apiRequest('/system/settings', { method: 'PUT', body: JSON.stringify({ settings }) }),
    backups: () => apiRequest<Array<{ filename: string; size: number; created_at: string }>>('/system/backups'),
    createBackup: () => apiRequest<{ filename: string; size: number; created_at: string }>('/system/backups', { method: 'POST' }),
  },

  // AI & OCR
  ai: {
    ocr: (data: { document_id?: string; text_content?: string }) =>
      apiRequest<any>('/ai/ocr', { method: 'POST', body: JSON.stringify(data) }),
    classify: (data: { text: string; title?: string }) =>
      apiRequest<any>('/ai/classify', { method: 'POST', body: JSON.stringify(data) }),
    summarize: (data: { text?: string; document_id?: string }) =>
      apiRequest<any>('/ai/summarize', { method: 'POST', body: JSON.stringify(data) }),
    search: (q: string) => apiRequest<any[]>(`/ai/search?q=${encodeURIComponent(q)}`),
    chat: (data: { message: string; conversation_history?: any[]; document_context_id?: string }) =>
      apiRequest<any>('/ai/chatbot', { method: 'POST', body: JSON.stringify(data) }),
    extractFields: (data: { text?: string; document_id?: string }) =>
      apiRequest<any>('/ai/extract-fields', { method: 'POST', body: JSON.stringify(data) }),
  },

  requests: {
    types: () => apiRequest<DocumentTypeDefinition[]>('/requests/types'),
    list: (params: { page?: number; limit?: number; status?: string; search?: string } = {}) =>
      apiRequest<DocumentRequest[]>(`/requests?${qs(params)}`),
    get: (id: string) => apiRequest<DocumentRequest>(`/requests/${id}`),
    create: (data: { document_type_id: string; title: string; purpose?: string; priority?: string; document_ids: string[] }) =>
      apiRequest<DocumentRequest>('/requests', { method: 'POST', body: JSON.stringify(data) }),
    history: (id: string) => apiRequest<{ request_id: string; request_number: string; steps: any[]; history: any[] }>(`/requests/${id}/history`),
    resubmit: (id: string, data: { document_ids: string[]; remarks: string }) =>
      apiRequest<DocumentRequest>(`/requests/${id}/resubmit`, { method: 'POST', body: JSON.stringify(data) }),
  },

  workflows: {
    get: (id: string) => apiRequest<DocumentRequest>(`/workflows/${id}`),
    verify: (id: string, data: { remarks: string; faculty_user_id?: string | null }) =>
      apiRequest<DocumentRequest>(`/workflows/${id}/verify`, { method: 'POST', body: JSON.stringify(data) }),
    assign: (id: string, faculty_user_id: string) =>
      apiRequest<DocumentRequest>(`/workflows/${id}/assign`, { method: 'POST', body: JSON.stringify({ faculty_user_id }) }),
    approve: (id: string, remarks: string) =>
      apiRequest<DocumentRequest>(`/workflows/${id}/approve`, { method: 'POST', body: JSON.stringify({ remarks }) }),
    reject: (id: string, remarks: string) =>
      apiRequest<DocumentRequest>(`/workflows/${id}/reject`, { method: 'POST', body: JSON.stringify({ remarks }) }),
    archive: (id: string) => apiRequest<{ job_id: string; message: string }>(`/workflows/${id}/archive`, { method: 'POST' }),
    pending: () => apiRequest<DocumentRequest[]>('/approvals/pending'),
  },

  student: {
    dashboard: () => apiRequest<any>('/student/dashboard'),
    profile: () => apiRequest<StudentProfile>('/student/profile'),
    updateProfile: (data: { semester?: number; academic_year?: string }) =>
      apiRequest<StudentProfile>('/student/profile', { method: 'PUT', body: JSON.stringify(data) }),
  },

  department: {
    dashboard: () => apiRequest<any>('/department/dashboard'),
    leaveRequests: () => apiRequest<LeaveRequest[]>('/department/leave-requests'),
    decideLeave: (id: string, data: { decision: 'APPROVED' | 'REJECTED'; remarks: string }) =>
      apiRequest<LeaveRequest>(`/department/leave-requests/${id}/decision`, { method: 'POST', body: JSON.stringify(data) }),
  },

  faculty: {
    dashboard: () => apiRequest<any>('/faculty/dashboard'),
    leaveRequests: () => apiRequest<LeaveRequest[]>('/faculty/leave-requests'),
    createLeave: (data: { leave_type: string; start_date: string; end_date: string; reason: string }) =>
      apiRequest<LeaveRequest>('/faculty/leave-requests', { method: 'POST', body: JSON.stringify(data) }),
  },

  automation: {
    dashboard: () => apiRequest<{ job_counts: any[]; bots: AutomationBot[]; recent_jobs: AutomationJob[] }>('/automation/dashboard'),
    bots: () => apiRequest<AutomationBot[]>('/automation/bots'),
    updateBot: (id: string, data: Partial<Pick<AutomationBot, 'bot_name' | 'description' | 'is_active'>>) =>
      apiRequest<AutomationBot>(`/automation/bots/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    runBot: (id: string, data: { request_id?: string; document_id?: string; payload?: Record<string, any>; priority?: number }) =>
      apiRequest<{ job_id: string; message: string }>(`/automation/bots/${id}/run`, { method: 'POST', body: JSON.stringify(data) }),
    jobs: (params: { page?: number; limit?: number; status?: string; bot_type?: string } = {}) =>
      apiRequest<AutomationJob[]>(`/automation/jobs?${qs(params)}`),
    job: (id: string) => apiRequest<AutomationJob>(`/automation/jobs/${id}`),
    retry: (id: string) => apiRequest<{ job_id: string; status: string }>(`/automation/jobs/${id}/retry`, { method: 'POST' }),
    runs: () => apiRequest<BotRun[]>('/automation/runs'),
    recover: () => apiRequest<{ recovered_jobs: number }>('/automation/recover', { method: 'POST' }),
  },

  certificates: {
    getForRequest: (requestId: string) => apiRequest<any>(`/certificates/request/${requestId}`),
    download: (generatedId: string, filename: string) => downloadWithAuth(`/certificates/${generatedId}/download`, filename),
  },

  academic: {
    courses: () => apiRequest<any[]>('/academic/courses'),
    createCourse: (data: any) => apiRequest<any>('/academic/courses', { method: 'POST', body: JSON.stringify(data) }),
    updateCourse: (id: string, data: any) => apiRequest<any>(`/academic/courses/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    students: () => apiRequest<StudentProfile[]>('/academic/students'),
    saveStudentProfile: (userId: string, data: any) => apiRequest<any>(`/academic/students/${userId}/profile`, { method: 'PUT', body: JSON.stringify(data) }),
    faculty: () => apiRequest<FacultyProfile[]>('/academic/faculty'),
    saveFacultyProfile: (userId: string, data: any) => apiRequest<any>(`/academic/faculty/${userId}/profile`, { method: 'PUT', body: JSON.stringify(data) }),
    documentTypes: () => apiRequest<DocumentTypeDefinition[]>('/academic/document-types'),
    createDocumentType: (data: any) => apiRequest<DocumentTypeDefinition>('/academic/document-types', { method: 'POST', body: JSON.stringify(data) }),
    updateDocumentType: (id: string, data: any) => apiRequest<DocumentTypeDefinition>(`/academic/document-types/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    templates: () => apiRequest<any[]>('/academic/templates'),
    createTemplate: (data: any) => apiRequest<any>('/academic/templates', { method: 'POST', body: JSON.stringify(data) }),
    updateTemplate: (id: string, data: any) => apiRequest<any>(`/academic/templates/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  },

  reports: {
    overview: () => apiRequest<any>('/reports/overview'),
    documents: () => apiRequest<any[]>('/reports/documents'),
    workflows: () => apiRequest<any[]>('/reports/workflows'),
    automation: () => apiRequest<any[]>('/reports/automation'),
    departments: () => apiRequest<any[]>('/reports/departments'),
  },
};
