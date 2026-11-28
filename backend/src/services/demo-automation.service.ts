import { config } from '../config';
import { getDatabase } from '../db/database';
import { logger } from '../utils/logger';
import { TokenPayload } from '../utils/jwt';
import { approveFacultyRequest, verifyDepartmentRequest } from './workflow.service';

/**
 * Opt-in demonstration mode.
 *
 * IU-DWAS is designed around human approval. When AUTO_APPROVE_DEMO=true the
 * worker simulates the two human decisions with the seeded Super Admin actor
 * so a demo request can reach READY without clicks. It is deliberately blocked
 * in production and disabled by default.
 */
export function isDemoAutoApprovalEnabled(): boolean {
  return Boolean(config.autoApproveDemo) && config.nodeEnv !== 'production';
}

export function autoAdvanceDemoRequest(requestId: string): boolean {
  if (!isDemoAutoApprovalEnabled()) return false;

  const db = getDatabase();
  const request = db.prepare('SELECT * FROM document_requests WHERE request_id = ?').get(requestId) as any;
  if (!request) return false;
  if (!['PENDING_DEPT_REVIEW', 'PENDING_APPROVAL'].includes(request.status)) return false;

  const admin = db.prepare(`
    SELECT user_id, email, role, department_id FROM users
    WHERE role = 'SUPER_ADMIN' AND is_active = 1
    ORDER BY created_at ASC LIMIT 1
  `).get() as any;
  if (!admin) {
    logger.warn('AUTO_APPROVE_DEMO is enabled but no active Super Admin exists; skipping demo approval.');
    return false;
  }

  const faculty = request.status === 'PENDING_DEPT_REVIEW'
    ? db.prepare(`
        SELECT user_id FROM users
        WHERE role = 'FACULTY' AND department_id = ? AND is_active = 1
        ORDER BY created_at ASC LIMIT 1
      `).get(request.department_id) as any
    : request.assigned_to ? { user_id: request.assigned_to } : null;
  if (!faculty) {
    logger.warn(`AUTO_APPROVE_DEMO is enabled but request ${request.request_number} has no eligible faculty reviewer; skipping demo approval.`);
    return false;
  }

  const actor: TokenPayload = {
    userId: admin.user_id,
    email: admin.email,
    role: admin.role,
    departmentId: admin.department_id,
  };

  try {
    if (request.status === 'PENDING_DEPT_REVIEW') {
      verifyDepartmentRequest(
        actor,
        requestId,
        'Demo automation mode: department verification simulated by an authorized Super Admin.',
        faculty.user_id
      );
    }
    approveFacultyRequest(
      actor,
      requestId,
      'Demo automation mode: faculty approval simulated by an authorized Super Admin.'
    );
    logger.warn(`AUTO_APPROVE_DEMO advanced request ${request.request_number} without human decisions.`);
    return true;
  } catch (error: any) {
    logger.warn(`AUTO_APPROVE_DEMO skipped request ${request.request_number}: ${error?.message || error}`);
    return false;
  }
}
