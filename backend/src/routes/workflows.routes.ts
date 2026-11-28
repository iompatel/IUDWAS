import { Router } from 'express';
import { RequestsController } from '../controllers/requests.controller';
import { WorkflowsController } from '../controllers/workflows.controller';
import { authenticate } from '../middleware/auth.middleware';
import { requireRole } from '../middleware/rbac.middleware';
import { validate } from '../middleware/validate.middleware';
import { authenticatedIpLimiter, authenticatedUserLimiter } from '../middleware/rate-limit.middleware';
import { advanceWorkflowSchema, assignmentSchema, decisionSchema, listRequestsQuerySchema, requestIdParamSchema, verificationSchema } from '../schemas/workflow.schemas';

export const workflowsRouter = Router();
workflowsRouter.use(authenticate, authenticatedIpLimiter, authenticatedUserLimiter);
workflowsRouter.get('/', validate({ query: listRequestsQuerySchema }), RequestsController.list);
workflowsRouter.get('/:id', validate({ params: requestIdParamSchema }), WorkflowsController.get);
workflowsRouter.get('/:id/history', validate({ params: requestIdParamSchema }), RequestsController.history);
workflowsRouter.post('/:id/verify', requireRole('SUPER_ADMIN', 'DEPT_ADMIN'), validate({ params: requestIdParamSchema, body: verificationSchema }), WorkflowsController.verify);
workflowsRouter.post('/:id/assign', requireRole('SUPER_ADMIN', 'DEPT_ADMIN'), validate({ params: requestIdParamSchema, body: assignmentSchema }), WorkflowsController.assign);
workflowsRouter.post('/:id/approve', requireRole('SUPER_ADMIN', 'FACULTY'), validate({ params: requestIdParamSchema, body: decisionSchema }), WorkflowsController.approve);
workflowsRouter.post('/:id/reject', requireRole('SUPER_ADMIN', 'DEPT_ADMIN', 'FACULTY'), validate({ params: requestIdParamSchema, body: decisionSchema }), WorkflowsController.reject);
workflowsRouter.post('/:id/archive', validate({ params: requestIdParamSchema }), WorkflowsController.archive);
workflowsRouter.post('/:id/advance', validate({ params: requestIdParamSchema, body: advanceWorkflowSchema }), WorkflowsController.advance);

export const approvalsRouter = Router();
approvalsRouter.use(authenticate, authenticatedIpLimiter, authenticatedUserLimiter);
approvalsRouter.get('/pending', requireRole('SUPER_ADMIN', 'DEPT_ADMIN', 'FACULTY'), RequestsController.pendingApprovals);
