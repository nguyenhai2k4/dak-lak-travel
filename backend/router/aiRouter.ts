import { Router } from 'express';
import {
  getAiStatus,
  getAiTraces,
  postAiChat,
  postAiFeedback,
} from '../controllers/aiController.ts';
import { requireAdmin, requireAuth } from '../middleware/authMiddleware.ts';
import { aiChatRateLimiter } from '../middleware/rateLimiter.ts';

export const aiRouter = Router();

aiRouter.get('/status', getAiStatus);
aiRouter.post('/chat', aiChatRateLimiter, postAiChat);
aiRouter.post('/feedback', postAiFeedback);
aiRouter.get('/traces', requireAuth, requireAdmin, getAiTraces);
