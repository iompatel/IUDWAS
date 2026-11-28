import { Router } from 'express';
import { ReportsController } from '../controllers/reports.controller';
import { authenticate } from '../middleware/auth.middleware';
import { requireRole } from '../middleware/rbac.middleware';
import { authenticatedIpLimiter, authenticatedUserLimiter } from '../middleware/rate-limit.middleware';

const router = Router();
router.use(authenticate, authenticatedIpLimiter, authenticatedUserLimiter, requireRole('SUPER_ADMIN', 'DEPT_ADMIN'));
router.get('/overview', ReportsController.overview);
router.get('/documents', ReportsController.documents);
router.get('/workflows', ReportsController.workflows);
router.get('/automation', ReportsController.automation);
router.get('/departments', ReportsController.departments);
export default router;
