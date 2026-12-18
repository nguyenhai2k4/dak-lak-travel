import { Router } from 'express';
import {
  createUserHandler,
  listUsersHandler,
  updateUserHandler,
} from '../controllers/adminUsersController.ts';
import { requireAdmin, requireAuth } from '../middleware/authMiddleware.ts';

export const adminUsersRouter = Router();
adminUsersRouter.use(requireAuth, requireAdmin);

adminUsersRouter.get('/', listUsersHandler);
adminUsersRouter.post('/', createUserHandler);
adminUsersRouter.patch('/:id', updateUserHandler);
