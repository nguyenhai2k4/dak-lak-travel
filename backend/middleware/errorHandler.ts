import { type NextFunction, type Request, type Response } from 'express';
import { isServiceError } from '../utils/errors.ts';

export function handleServiceError(res: Response, next: NextFunction, err: unknown): void {
  if (isServiceError(err)) {
    res.status(err.statusCode).json({ error: err.message, code: err.code });
    return;
  }
  next(err);
}

export function globalErrorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (isServiceError(err)) {
    if (!res.headersSent) {
      res.status(err.statusCode).json({ error: err.message, code: err.code });
    }
    return;
  }

  console.error(`[API Error] ${req.method} ${req.originalUrl}:`, err);
  if (res.headersSent) return;
  const message =
    err instanceof Error && process.env.NODE_ENV !== 'production'
      ? err.message
      : 'Đã xảy ra lỗi máy chủ nội bộ.';
  res.status(500).json({ error: message });
}
