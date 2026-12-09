import { Injectable, NestMiddleware } from '@nestjs/common';
import type { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';

/** Request ID header names */
export const REQUEST_ID_HEADER = 'x-request-id';
export const REQUEST_ID_RESPONSE_HEADER = 'X-Request-ID';

/** Generate a new request ID */
export function generateRequestId(): string {
  return uuidv4();
}

/** Extract request ID from headers or generate new one */
export function extractRequestId(req: Request): string {
  const headerId = req.headers[REQUEST_ID_HEADER];
  return Array.isArray(headerId) ? headerId[0] : headerId ?? generateRequestId();
}

/** Middleware that adds request ID to request and response */
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const requestId = extractRequestId(req);
    req.requestId = requestId;
    res.setHeader(REQUEST_ID_RESPONSE_HEADER, requestId);
    next();
  }
}

/** Extend Express Request type to include requestId */
declare global {
  namespace Express {
    interface Request {
      requestId?: string;
    }
  }
}