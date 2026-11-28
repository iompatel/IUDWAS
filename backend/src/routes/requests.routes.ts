import { Router } from 'express';
import { RequestsController } from '../controllers/requests.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { authenticatedIpLimiter, authenticatedUserLimiter } from '../middleware/rate-limit.middleware';
import { createRequestSchema, listRequestsQuerySchema, requestIdParamSchema, resubmitRequestSchema } from '../schemas/workflow.schemas';

const router = Router();
router.use(authenticate, authenticatedIpLimiter, authenticatedUserLimiter);
router.get('/types', RequestsController.listDocumentTypes);
router.get('/', validate({ query: listRequestsQuerySchema }), RequestsController.list);
router.post('/', validate({ body: createRequestSchema }), RequestsController.create);
router.get('/:id', validate({ params: requestIdParamSchema }), RequestsController.get);
router.get('/:id/history', validate({ params: requestIdParamSchema }), RequestsController.history);
router.post('/:id/resubmit', validate({ params: requestIdParamSchema, body: resubmitRequestSchema }), RequestsController.resubmit);

export default router;
