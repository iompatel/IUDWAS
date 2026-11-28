import { getDatabase } from '../db/database';
import { TokenPayload } from '../utils/jwt';

export function canAccessRequest(user: TokenPayload, request: any): boolean {
  if (user.role === 'SUPER_ADMIN') return true;
  if (user.role === 'STUDENT') return request.requester_id === user.userId;
  if (user.role === 'DEPT_ADMIN') return !!user.departmentId && request.department_id === user.departmentId;
  if (user.role === 'FACULTY') {
    if (request.requester_id === user.userId) return true;
    return request.assigned_to === user.userId;
  }
  return false;
}

export function getAuthorizedRequest(requestId: string, user: TokenPayload): any | null {
  const db = getDatabase();
  const request = db.prepare('SELECT * FROM document_requests WHERE request_id = ?').get(requestId) as any;
  return request && canAccessRequest(user, request) ? request : null;
}

export function requestScopeSql(user: TokenPayload, alias = 'r'): { clause: string; params: any[] } {
  if (user.role === 'SUPER_ADMIN') return { clause: '1=1', params: [] };
  if (user.role === 'STUDENT') return { clause: `${alias}.requester_id = ?`, params: [user.userId] };
  if (user.role === 'DEPT_ADMIN') return { clause: `${alias}.department_id = ?`, params: [user.departmentId || ''] };
  return {
    clause: `(${alias}.assigned_to = ? OR ${alias}.requester_id = ?)`,
    params: [user.userId, user.userId],
  };
}
