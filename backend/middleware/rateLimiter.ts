import { type NextFunction, type Request, type Response } from 'express';
import { AI_CHAT_RATE_LIMIT_MAX, AI_CHAT_RATE_LIMIT_WINDOW_MS } from '../config.ts';

interface RateEntry {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateEntry>();

function isRateLimited(clientKey: string): boolean {
  const now = Date.now();
  if (rateBuckets.size > 500) {
    for (const [key, entry] of rateBuckets.entries()) {
      if (now > entry.resetAt) {
        rateBuckets.delete(key);
      }
    }
  }
  const existing = rateBuckets.get(clientKey);
  if (!existing || now > existing.resetAt) {
    rateBuckets.set(clientKey, { count: 1, resetAt: now + AI_CHAT_RATE_LIMIT_WINDOW_MS });
    return false;
  }
  if (existing.count >= AI_CHAT_RATE_LIMIT_MAX) {
    return true;
  }
  existing.count += 1;
  return false;
}

export function aiChatRateLimiter(req: Request, res: Response, next: NextFunction): void {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (isRateLimited(clientIp)) {
    res.status(429).json({
      error: 'Bạn đang gửi yêu cầu hơi nhanh. Vui lòng thử lại sau ít phút.',
    });
    return;
  }
  next();
}
