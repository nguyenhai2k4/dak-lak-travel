import { Router } from 'express';
import { uploadImageHandler } from '../controllers/uploadController.ts';
import { requireAuth } from '../middleware/authMiddleware.ts';
import { uploadSingleImage } from '../middleware/uploadMiddleware.ts';

export const uploadRouter = Router();

uploadRouter.post('/', requireAuth, uploadSingleImage, uploadImageHandler);
