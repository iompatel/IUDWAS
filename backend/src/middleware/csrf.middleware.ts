import { NextFunction, Request, Response } from 'express';
import { config } from '../config';
import { sendError } from '../utils/response';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Origin enforcement for state-changing requests authenticated by cookies. */
export function enforceCookieOrigin(req: Request, res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method) || (!req.cookies?.iudwas_access && !req.cookies?.iudwas_refresh) || req.headers.authorization) {
    next();
    return;
  }
  const origin = req.headers.origin;
  if (!origin || !config.corsOrigins.includes(origin)) {
    sendError(res, 'CSRF_ORIGIN_REJECTED', 'The request origin is not authorized for this session', 403);
    return;
  }
  next();
}
