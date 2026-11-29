import { NextFunction, Request, Response } from 'express';

const GUARDED_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function jsonOnlyMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (!GUARDED_METHODS.has(req.method)) {
    next();
    return;
  }
  const contentType = req.headers['content-type'] ?? '';
  if (contentType.startsWith('application/json')) {
    next();
    return;
  }
  res.status(415).json({
    error: {
      code: 'UNSUPPORTED_MEDIA_TYPE',
      message: 'Požadavek musí být ve formátu JSON.',
    },
  });
}
