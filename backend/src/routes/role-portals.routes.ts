import { Router } from 'express';
import { RequestsController } from '../controllers/requests.controller';
import { RolePortalsController } from '../controllers/role-portals.controller';
import { WorkflowsController } from '../controllers/workflows.controller';
import { authenticate } from '../middleware/auth.middleware';
import { requireRole } from '../middleware/rbac.middleware';
import { validate } from '../middleware/validate.middleware';
import { authenticatedIpLimiter, authenticatedUserLimiter } from '../middleware/rate-limit.middleware';
import {
  assignmentSchema, createRequestSchema, decisionSchema, leaveDecisionSchema,
  leaveRequestSchema, listRequestsQuerySchema, profileUpdateSchema, requestIdParamSchema,
  verificationSchema,
} from '../schemas/workflow.schemas';

const secured = (router: Router) => router.use(authenticate, authenticatedIpLimiter, authenticatedUserLimiter);

export const studentRouter = Router();
secured(studentRouter);
studentRouter.use(requireRole('STUDENT'));
studentRouter.get('/dashboard', RolePortalsController.studentDashboard);
studentRouter.get('/profile', RolePortalsController.studentProfile);
studentRouter.put('/profile', validate({ body: profileUpdateSchema }), RolePortalsController.updateStudentProfile);
studentRouter.get('/requests', validate({ query: listRequestsQuerySchema }), RequestsController.list);
studentRouter.post('/requests', validate({ body: createRequestSchema }), RequestsController.create);
studentRouter.get('/requests/:id', validate({ params: requestIdParamSchema }), RequestsController.get);

export const departmentRouter = Router();
secured(departmentRouter);
departmentRouter.use(requireRole('SUPER_ADMIN', 'DEPT_ADMIN'));
departmentRouter.get('/dashboard', RolePortalsController.departmentDashboard);
departmentRouter.get('/requests', validate({ query: listRequestsQuerySchema }), RequestsController.list);
departmentRouter.get('/requests/:id', validate({ params: requestIdParamSchema }), RequestsController.get);
departmentRouter.post('/requests/:id/verify', validate({ params: requestIdParamSchema, body: verificationSchema }), WorkflowsController.verify);
departmentRouter.post('/requests/:id/assign', validate({ params: requestIdParamSchema, body: assignmentSchema }), WorkflowsController.assign);
departmentRouter.post('/requests/:id/reject', validate({ params: requestIdParamSchema, body: decisionSchema }), WorkflowsController.reject);
departmentRouter.get('/leave-requests', RolePortalsController.listLeaveRequests);
departmentRouter.post('/leave-requests/:id/decision', validate({ params: requestIdParamSchema, body: leaveDecisionSchema }), RolePortalsController.decideLeaveRequest);

export const facultyRouter = Router();
secured(facultyRouter);
facultyRouter.use(requireRole('FACULTY'));
facultyRouter.get('/dashboard', RolePortalsController.facultyDashboard);
facultyRouter.get('/assigned-requests', validate({ query: listRequestsQuerySchema }), RequestsController.list);
facultyRouter.post('/requests/:id/approve', validate({ params: requestIdParamSchema, body: decisionSchema }), WorkflowsController.approve);
facultyRouter.post('/requests/:id/reject', validate({ params: requestIdParamSchema, body: decisionSchema }), WorkflowsController.reject);
facultyRouter.get('/leave-requests', RolePortalsController.listLeaveRequests);
facultyRouter.post('/leave-requests', validate({ body: leaveRequestSchema }), RolePortalsController.createLeaveRequest);
