import { getDatabase } from '../db/database';
import { TokenPayload } from '../utils/jwt';

export function canReadDocument(user: TokenPayload, document: any): boolean {
  if (user.role === 'SUPER_ADMIN') return true;
  if (document.uploaded_by === user.userId || document.doc_uploader === user.userId) return true;
  const documentId = document.document_id || document.id;
  const shared = getDatabase().prepare('SELECT 1 FROM document_shares WHERE document_id = ? AND user_id = ?').get(documentId, user.userId);
  if (shared) return true;
  // Students may only read their own uploads or documents explicitly shared with them.
  if (user.role === 'STUDENT') return false;
  const departmentId = document.department_id || document.doc_department_id;
  if (!user.departmentId || departmentId !== user.departmentId) return false;
  if (user.role === 'DEPT_ADMIN') return true;
  if (user.role === 'FACULTY') {
    if (!document.is_confidential) return true;
    const id = documentId;
    const assigned = getDatabase().prepare(`
      SELECT 1 FROM request_documents rd JOIN document_requests r ON r.request_id = rd.request_id
      WHERE rd.document_id = ? AND r.assigned_to = ? LIMIT 1
    `).get(id, user.userId);
    return Boolean(assigned);
  }
  return false;
}

export function documentScopeSql(user: TokenPayload, alias = 'd'): { clause: string; params: any[] } {
  if (user.role === 'SUPER_ADMIN') return { clause: '1=1', params: [] };
  if (user.role === 'STUDENT') {
    return {
      clause: `(${alias}.uploaded_by = ? OR EXISTS (SELECT 1 FROM document_shares ds WHERE ds.document_id = ${alias}.document_id AND ds.user_id = ?))`,
      params: [user.userId, user.userId],
    };
  }
  if (user.role === 'DEPT_ADMIN') {
    if (!user.departmentId) return { clause: `${alias}.uploaded_by = ?`, params: [user.userId] };
    return {
      clause: `(${alias}.department_id = ? OR ${alias}.uploaded_by = ?)`,
      params: [user.departmentId, user.userId],
    };
  }
  if (user.role === 'FACULTY') {
    return {
      clause: `(${alias}.uploaded_by = ? OR (${alias}.department_id = ? AND ${alias}.is_confidential = 0) OR EXISTS (SELECT 1 FROM document_shares ds WHERE ds.document_id = ${alias}.document_id AND ds.user_id = ?) OR EXISTS (SELECT 1 FROM request_documents rd JOIN document_requests r ON r.request_id = rd.request_id WHERE rd.document_id = ${alias}.document_id AND r.assigned_to = ?))`,
      params: [user.userId, user.departmentId || '', user.userId, user.userId],
    };
  }
  return { clause: '1=0', params: [] };
}

export function canManageDocument(user: TokenPayload, document: any): boolean {
  if (user.role === 'SUPER_ADMIN') return true;
  if (document.uploaded_by === user.userId || document.doc_uploader === user.userId) return true;
  return user.role === 'DEPT_ADMIN' && !!user.departmentId && document.department_id === user.departmentId;
}
