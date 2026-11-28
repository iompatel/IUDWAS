import { Router } from 'express';
import { AutomationController } from '../controllers/automation.controller';
import { authenticate } from '../middleware/auth.middleware';
import { requireRole } from '../middleware/rbac.middleware';
import { validate } from '../middleware/validate.middleware';
import { authenticatedIpLimiter, authenticatedUserLimiter } from '../middleware/rate-limit.middleware';
import { idParamSchema } from '../schemas';
import { automationListQuerySchema, botRunSchema, botUpdateSchema } from '../schemas/workflow.schemas';

const router = Router();
router.use(authenticate, authenticatedIpLimiter, authenticatedUserLimiter, requireRole('SUPER_ADMIN'));
router.get('/dashboard', AutomationController.dashboard);
router.get('/bots', AutomationController.listBots);
router.put('/bots/:id', validate({ params: idParamSchema, body: botUpdateSchema }), AutomationController.updateBot);
router.post('/bots/:id/run', validate({ params: idParamSchema, body: botRunSchema }), AutomationController.runBot);
router.get('/jobs', validate({ query: automationListQuerySchema }), AutomationController.listJobs);
router.get('/jobs/:id', validate({ params: idParamSchema }), AutomationController.getJob);
router.post('/jobs/:id/retry', validate({ params: idParamSchema }), AutomationController.retryJob);
router.get('/runs', AutomationController.listRuns);
router.post('/recover', AutomationController.recover);

export default router;
