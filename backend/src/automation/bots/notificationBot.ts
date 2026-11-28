import { recordAuditLog } from '../../middleware/audit.middleware';
import { notifyUser } from '../../services/notification.service';
import { AutomationBotModule } from '../engine/types';

export const notificationBot: AutomationBotModule = {
  type: 'NOTIFICATION',
  async execute({ job, payload, log }) {
    if (!payload.userId || !payload.title || !payload.message) {
      throw new Error('Notification Bot requires userId, title and message');
    }
    const notificationId = notifyUser({
      userId: payload.userId,
      title: payload.title,
      message: payload.message,
      priority: payload.priority || 'NORMAL',
      relatedResourceType: payload.relatedResourceType || 'document_request',
      relatedResourceId: payload.relatedResourceId || job.request_id,
    });
    if (!notificationId) throw new Error('Notification recipient is missing or inactive');
    recordAuditLog(null, 'AUTOMATED_NOTIFICATION_SENT', 'NOTIFICATION', notificationId, null, 'IU-DWAS Worker', {
      userId: payload.userId, requestId: job.request_id,
    });
    log(`In-app notification ${notificationId} persisted`);
    return { notificationId, channel: 'in_app' };
  },
};
