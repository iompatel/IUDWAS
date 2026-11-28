import { getDatabase } from '../../db/database';
import { config } from '../../config';
import { logger } from '../../utils/logger';
import { enqueueAutomationJob, recoverAbandonedJobs } from './jobQueue';
import { EnqueueInput } from './types';
import { isAutoApprovalEnabled, maybeAutoApproveRequest } from '../../services/auto-approval.service';

export interface MaintenanceResult {
  recovered: number;
  reminders: number;
  archived: number;
  leaveReminders: number;
  autoApproved: number;
  requeuedValidations: number;
}

function safeEnqueue(input: EnqueueInput, label: string): boolean {
  try {
    enqueueAutomationJob(input);
    return true;
  } catch (error: any) {
    // A disabled bot or a deleted target must never stop the worker loop.
    logger.warn(`Maintenance could not queue ${label}: ${error?.message || error}`);
    return false;
  }
}

/**
 * Lightweight scheduler tick for the standalone worker. It recovers abandoned
 * locks, queues SLA reminders, archives completed requests after the configured
 * retention window, and reminds department admins about pending leave.
 */
export function runMaintenanceTick(): MaintenanceResult {
  const recovered = recoverAbandonedJobs();
  const db = getDatabase();
  const dayKey = new Date().toISOString().slice(0, 10);

  // Repair requests left in VALIDATING by an interrupted/legacy submission.
  // The absence of active intake and verification jobs means no future worker
  // action can advance the request unless a new verification job is created.
  let requeuedValidations = 0;
  const orphanedValidations = db.prepare(`
    SELECT r.request_id, r.submitted_at
    FROM document_requests r
    WHERE r.status = 'VALIDATING'
      AND NOT EXISTS (
        SELECT 1 FROM automation_jobs j JOIN automation_bots b ON b.bot_id = j.bot_id
        WHERE j.request_id = r.request_id AND b.bot_type = 'DOCUMENT_INTAKE'
          AND j.status IN ('PENDING', 'RUNNING', 'RETRYING')
      )
      AND NOT EXISTS (
        SELECT 1 FROM automation_jobs j JOIN automation_bots b ON b.bot_id = j.bot_id
        WHERE j.request_id = r.request_id AND b.bot_type = 'DOCUMENT_VERIFICATION'
          AND j.status IN ('PENDING', 'RUNNING', 'RETRYING')
      )
  `).all() as any[];
  for (const request of orphanedValidations) {
    const queued = safeEnqueue({
      botType: 'DOCUMENT_VERIFICATION',
      requestId: request.request_id,
      priority: 2,
      idempotencyKey: `verify:recovery:${request.request_id}:${request.submitted_at || 'unknown-submission'}`,
    }, `orphaned validation recovery for ${request.request_id}`);
    if (queued) requeuedValidations += 1;
  }

  const overdue = db.prepare(`
    SELECT r.request_id, r.request_number, r.requester_id, r.assigned_to,
           r.department_id, r.status
    FROM document_requests r
    WHERE r.due_at IS NOT NULL AND datetime(r.due_at) < datetime('now')
      AND r.status IN ('PENDING_DEPT_REVIEW', 'PENDING_APPROVAL')
  `).all() as any[];
  let reminders = 0;
  for (const request of overdue) {
    let recipients: string[] = [];
    if (request.status === 'PENDING_APPROVAL' && request.assigned_to) recipients = [request.assigned_to];
    else recipients = (db.prepare("SELECT user_id FROM users WHERE role = 'DEPT_ADMIN' AND department_id = ? AND is_active = 1").all(request.department_id) as any[]).map((row) => row.user_id);
    for (const userId of recipients) {
      const queued = safeEnqueue({
        botType: 'NOTIFICATION', requestId: request.request_id, priority: 2,
        idempotencyKey: `overdue:${request.request_id}:${userId}:${dayKey}`,
        payload: {
          userId,
          title: 'Overdue Approval Task',
          message: `${request.request_number} has passed its SLA and requires human action.`,
          priority: 'URGENT',
          relatedResourceType: 'document_request',
          relatedResourceId: request.request_id,
        },
      }, `overdue reminder for ${request.request_number}`);
      if (queued) reminders += 1;
    }
  }

  let archived = 0;
  const retentionDays = Number(config.autoArchiveAfterDays);
  if (Number.isFinite(retentionDays) && retentionDays >= 0) {
    const ready = db.prepare(`
      SELECT request_id FROM document_requests
      WHERE status = 'READY' AND completed_at IS NOT NULL
        AND datetime(completed_at) <= datetime('now', ?)
    `).all(`-${Math.floor(retentionDays)} days`) as any[];
    for (const request of ready) {
      const queued = safeEnqueue({
        botType: 'ARCHIVE', requestId: request.request_id, priority: 8,
        idempotencyKey: `archive:auto:${request.request_id}`,
      }, `auto-archive for ${request.request_id}`);
      if (queued) archived += 1;
    }
  }

  let leaveReminders = 0;
  const pendingLeaves = db.prepare(`
    SELECT l.leave_id, l.request_number, l.department_id, l.start_date
    FROM leave_requests l
    WHERE l.status = 'PENDING' AND date(l.start_date) <= date('now', '+2 days')
  `).all() as any[];
  for (const leave of pendingLeaves) {
    const admins = db.prepare(`
      SELECT user_id FROM users
      WHERE role = 'DEPT_ADMIN' AND department_id = ? AND is_active = 1
    `).all(leave.department_id) as any[];
    for (const admin of admins) {
      const queued = safeEnqueue({
        botType: 'NOTIFICATION', priority: 2,
        idempotencyKey: `leave-reminder:${leave.leave_id}:${admin.user_id}:${dayKey}`,
        payload: {
          userId: admin.user_id,
          title: 'Pending Leave Needs a Decision',
          message: `${leave.request_number} starts on ${leave.start_date} and is still awaiting a decision.`,
          priority: 'IMPORTANT',
          relatedResourceType: 'leave_request',
          relatedResourceId: leave.leave_id,
        },
      }, `leave reminder for ${leave.request_number}`);
      if (queued) leaveReminders += 1;
    }
  }

  let autoApproved = 0;
  if (isAutoApprovalEnabled()) {
    const pending = db.prepare(`
      SELECT request_id FROM document_requests
      WHERE status = 'PENDING_DEPT_REVIEW'
      ORDER BY submitted_at ASC LIMIT 25
    `).all() as any[];
    for (const request of pending) {
      try {
        if (maybeAutoApproveRequest(request.request_id).approved) autoApproved += 1;
      } catch (error: any) {
        logger.warn(`Auto-approval sweep skipped ${request.request_id}: ${error?.message || error}`);
      }
    }
  }

  return { recovered, reminders, archived, leaveReminders, autoApproved, requeuedValidations };
}
