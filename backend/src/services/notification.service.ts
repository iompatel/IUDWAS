/**
 * ============================================================================
 * SERVICE: In-App Notification Dispatcher (notification.service.ts)
 * ============================================================================
 *
 * Centralised notification creation used by workflow actions, RPA bots and
 * scheduled reminders. Every notification is persisted in SQLite and a
 * lightweight `notification:changed` event is broadcast so open dashboards
 * refresh instantly.
 *
 * The service never invents recipients: callers must pass a real user id or a
 * real department, and unknown users are skipped with a debug log.
 * ============================================================================
 */

import { v4 as uuidv4 } from 'uuid';
import { getDatabase } from '../db/database';
import { publishLiveEvent } from './live-events.service';
import { logger } from '../utils/logger';
import { NotificationPriority } from '../types';

export interface NotifyInput {
  userId: string;
  title: string;
  message: string;
  priority?: NotificationPriority;
  relatedResourceType?: string | null;
  relatedResourceId?: string | null;
  senderId?: string | null;
  senderName?: string | null;
  senderRole?: string | null;
  senderDepartmentName?: string | null;
  senderSignature?: string | null;
}

export function notifyUser(input: NotifyInput): string | null {
  try {
    if (!input.userId || !input.title || !input.message) return null;
    const db = getDatabase();
    const user = db.prepare('SELECT user_id FROM users WHERE user_id = ? AND is_active = 1').get(input.userId) as any;
    if (!user) {
      logger.debug(`Notification skipped for unknown/inactive user ${input.userId}`);
      return null;
    }

    const notificationId = uuidv4();
    db.prepare(`
      INSERT INTO notifications (
        notification_id, user_id, type, title, message, is_read, priority,
        sender_id, sender_name, sender_role, sender_department_name, sender_avatar_url, sender_signature,
        related_resource_type, related_resource_id, created_at
      ) VALUES (?, ?, 'in_app', ?, ?, 0, ?, ?, ?, ?, ?, NULL, ?, ?, ?, datetime('now'))
    `).run(
      notificationId,
      input.userId,
      input.title,
      input.message,
      input.priority || 'NORMAL',
      input.senderId || null,
      input.senderName || null,
      input.senderRole || null,
      input.senderDepartmentName || null,
      input.senderSignature || null,
      input.relatedResourceType || null,
      input.relatedResourceId || null
    );

    publishLiveEvent('notification:changed', {
      resource: 'notification',
      id: notificationId,
      target_user_id: input.userId,
    });

    return notificationId;
  } catch (err: any) {
    logger.error('Failed to create notification:', err?.message || err);
    return null;
  }
}

export function notifyDepartmentAdmins(
  departmentId: string | null | undefined,
  input: Omit<NotifyInput, 'userId'>
): number {
  if (!departmentId) return 0;
  const db = getDatabase();
  const admins = db
    .prepare("SELECT user_id FROM users WHERE role = 'DEPT_ADMIN' AND department_id = ? AND is_active = 1")
    .all(departmentId) as Array<{ user_id: string }>;

  let sent = 0;
  for (const admin of admins) {
    if (notifyUser({ ...input, userId: admin.user_id })) sent += 1;
  }
  return sent;
}

export function notifyRole(
  role: 'SUPER_ADMIN' | 'DEPT_ADMIN' | 'FACULTY' | 'STUDENT',
  input: Omit<NotifyInput, 'userId'>,
  departmentId?: string | null
): number {
  const db = getDatabase();
  const rows = departmentId
    ? (db
        .prepare('SELECT user_id FROM users WHERE role = ? AND department_id = ? AND is_active = 1')
        .all(role, departmentId) as Array<{ user_id: string }>)
    : (db.prepare('SELECT user_id FROM users WHERE role = ? AND is_active = 1').all(role) as Array<{
        user_id: string;
      }>);

  let sent = 0;
  for (const row of rows) {
    if (notifyUser({ ...input, userId: row.user_id })) sent += 1;
  }
  return sent;
}
