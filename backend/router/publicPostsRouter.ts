import { Router } from 'express';
import {
  getPublicPostBySlugHandler,
  listPublicPostsHandler,
} from '../controllers/publicPostsController.ts';
import { attachOptionalAuth } from '../middleware/authMiddleware.ts';

export const publicPostsRouter = Router();

publicPostsRouter.get('/', listPublicPostsHandler);
publicPostsRouter.get('/:slug', attachOptionalAuth, getPublicPostBySlugHandler);
