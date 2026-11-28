import { Request, Response } from 'express';
import { sendError, sendSuccess } from '../utils/response';
import {
  approveFacultyRequest,
  assignRequest,
  getRequestDetails,
  rejectRequest,
  verifyDepartmentRequest,
} from '../services/workflow.service';
import { canAccessRequest } from '../services/request-access.service';
import { enqueueAutomationJob } from '../automation/engine/jobQueue';

export class WorkflowsController {
  static advance(req: Request, res: Response): void {
    try {
      const requestId = String(req.params.id);
      const { action, remarks, faculty_user_id } = req.body;
      const updated = action === 'VERIFY'
        ? verifyDepartmentRequest(req.user!, requestId, remarks, faculty_user_id)
        : action === 'APPROVE'
          ? approveFacultyRequest(req.user!, requestId, remarks)
          : rejectRequest(req.user!, requestId, remarks);
      sendSuccess(res, updated);
    } catch (error: any) {
      sendError(res, 'WORKFLOW_ADVANCE_ERROR', error.message, 400);
    }
  }

  static get(req: Request, res: Response): void {
    try {
      const request = getRequestDetails(String(req.params.id));
      if (!request) {
        sendError(res, 'WORKFLOW_NOT_FOUND', 'Workflow instance was not found', 404);
        return;
      }
      if (!canAccessRequest(req.user!, request)) {
        sendError(res, 'WORKFLOW_FORBIDDEN', 'You cannot access this workflow', 403);
        return;
      }
      sendSuccess(res, request);
    } catch (error: any) {
      sendError(res, 'WORKFLOW_GET_ERROR', error.message, 500);
    }
  }

  static verify(req: Request, res: Response): void {
    try {
      sendSuccess(res, verifyDepartmentRequest(req.user!, String(req.params.id), req.body.remarks, req.body.faculty_user_id));
    } catch (error: any) {
      sendError(res, 'DEPARTMENT_VERIFICATION_ERROR', error.message, 400);
    }
  }

  static assign(req: Request, res: Response): void {
    try {
      sendSuccess(res, assignRequest(req.user!, String(req.params.id), req.body.faculty_user_id));
    } catch (error: any) {
      sendError(res, 'REQUEST_ASSIGNMENT_ERROR', error.message, 400);
    }
  }

  static approve(req: Request, res: Response): void {
    try {
      sendSuccess(res, approveFacultyRequest(req.user!, String(req.params.id), req.body.remarks));
    } catch (error: any) {
      sendError(res, 'FACULTY_APPROVAL_ERROR', error.message, 400);
    }
  }

  static reject(req: Request, res: Response): void {
    try {
      sendSuccess(res, rejectRequest(req.user!, String(req.params.id), req.body.remarks));
    } catch (error: any) {
      sendError(res, 'REQUEST_REJECTION_ERROR', error.message, 400);
    }
  }

  static archive(req: Request, res: Response): void {
    try {
      const request = getRequestDetails(String(req.params.id));
      if (!request || !canAccessRequest(req.user!, request)) {
        sendError(res, 'REQUEST_NOT_FOUND', 'Completed request was not found', 404);
        return;
      }
      if (req.user!.role === 'STUDENT' && request.requester_id !== req.user!.userId) {
        sendError(res, 'REQUEST_FORBIDDEN', 'You cannot archive this request', 403);
        return;
      }
      const jobId = enqueueAutomationJob({
        botType: 'ARCHIVE', requestId: request.request_id,
        idempotencyKey: `archive:${request.request_id}`, priority: 8,
      });
      sendSuccess(res, { job_id: jobId, message: 'Archive operation queued' }, undefined, 202);
    } catch (error: any) {
      sendError(res, 'ARCHIVE_QUEUE_ERROR', error.message, 400);
    }
  }
}
