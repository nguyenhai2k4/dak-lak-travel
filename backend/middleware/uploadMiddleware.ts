import { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';

export const allowedMimeToExt: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 }, // 4MB (safe within Vercel 4.5MB body limit)
  fileFilter: (_req, file, cb) => {
    if (allowedMimeToExt[file.mimetype]) {
      cb(null, true);
    } else {
      cb(new Error('Chỉ hỗ trợ định dạng ảnh JPG, PNG, WebP hoặc GIF (tối đa 4MB).'));
    }
  },
});

export function uploadSingleImage(req: Request, res: Response, next: NextFunction): void {
  upload.single('image')(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Upload thất bại.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Không có tệp ảnh nào được tải lên.' });
      return;
    }
    next();
  });
}
