import { Router } from 'express';
import { getCurrentUser, login, logout } from '../controllers/authController.ts';

export const authRouter = Router();

authRouter.post('/login', login);
authRouter.post('/logout', logout);
authRouter.get('/me', getCurrentUser);
