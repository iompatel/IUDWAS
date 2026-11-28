import { Router } from 'express';
import { z } from 'zod/v3';
import { CertificatesController } from '../controllers/certificates.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { authenticatedIpLimiter, authenticatedUserLimiter, publicReadLimiter } from '../middleware/rate-limit.middleware';
import { idParamSchema } from '../schemas';

const router = Router();
router.get('/verify/:code', publicReadLimiter, validate({ params: z.object({ code: z.string().regex(/^[a-f0-9]{48}$/) }).strict() }), CertificatesController.verifyPublic);
router.use(authenticate, authenticatedIpLimiter, authenticatedUserLimiter);
router.get('/request/:id', validate({ params: idParamSchema }), CertificatesController.getForRequest);
router.get('/:id/download', validate({ params: idParamSchema }), CertificatesController.download);

export default router;
