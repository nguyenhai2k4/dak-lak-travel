import { Router } from 'express';
import {
  createPost,
  deletePost,
  getPost,
  getPostsContext,
  listPosts,
  reorderPosts,
  retranslatePost,
  reviewPost,
  savePostTranslation,
  submitPost,
  updatePost,
} from '../controllers/adminPostsController.ts';
import { requireAdmin, requireAuth } from '../middleware/authMiddleware.ts';

export const adminPostsRouter = Router();
adminPostsRouter.use(requireAuth);

adminPostsRouter.get('/context', getPostsContext);
adminPostsRouter.get('/', listPosts);
adminPostsRouter.get('/:id', getPost);
adminPostsRouter.post('/', createPost);
adminPostsRouter.put('/:id', updatePost);
adminPostsRouter.post('/:id/submit', submitPost);
adminPostsRouter.post('/:id/review', requireAdmin, reviewPost);
adminPostsRouter.post('/:id/retranslate', requireAdmin, retranslatePost);
adminPostsRouter.post('/:id/translation', savePostTranslation);
adminPostsRouter.patch('/reorder', requireAdmin, reorderPosts);
adminPostsRouter.delete('/:id', deletePost);
