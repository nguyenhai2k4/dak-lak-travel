import { Router } from 'express';
import { adminPostsRouter } from './adminPostsRouter.ts';
import { adminUsersRouter } from './adminUsersRouter.ts';
import { aiRouter } from './aiRouter.ts';
import { authRouter } from './authRouter.ts';
import { publicPostsRouter } from './publicPostsRouter.ts';
import { uploadRouter } from './uploadRouter.ts';

export const apiRouter = Router();

apiRouter.use('/auth', authRouter);
apiRouter.use('/ai', aiRouter);
apiRouter.use('/posts', publicPostsRouter);
apiRouter.use('/admin/posts', adminPostsRouter);
apiRouter.use('/admin/uploads', uploadRouter);
apiRouter.use('/admin/users', adminUsersRouter);

export {
  adminPostsRouter,
  adminUsersRouter,
  aiRouter,
  authRouter,
  publicPostsRouter,
  uploadRouter,
};
