import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware';
import { requireRole } from '../middleware/rbac.middleware';
import { authenticatedIpLimiter, authenticatedUserLimiter } from '../middleware/rate-limit.middleware';
import { AnalyticsController } from '../controllers/analytics.controller';
import usersRoutes from './users.routes';
import departmentsRoutes from './departments.routes';
import documentsRoutes from './documents.routes';

const router = Router();
router.use(authenticate, authenticatedIpLimiter, authenticatedUserLimiter, requireRole('SUPER_ADMIN'));
router.get('/dashboard', AnalyticsController.getAdminMetrics);
router.use('/users', usersRoutes);
router.use('/departments', departmentsRoutes);
router.use('/documents', documentsRoutes);
export default router;
