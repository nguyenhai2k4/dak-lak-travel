import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { type Request, type Response } from 'express';
import { SUPABASE_STORAGE_BUCKET, UPLOADS_DIR } from '../config.ts';
import { getSupabaseAdmin, isUsingSupabase } from '../db/supabaseClient.ts';
import { allowedMimeToExt } from '../middleware/uploadMiddleware.ts';

export async function uploadImageHandler(req: Request, res: Response): Promise<void> {
  const file = req.file!;
  const ext = allowedMimeToExt[file.mimetype] || '.jpg';
  const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;

  try {
    if (isUsingSupabase()) {
      const supabase = getSupabaseAdmin();
      const storagePath = `cms/${filename}`;
      const { error: uploadErr } = await supabase.storage
        .from(SUPABASE_STORAGE_BUCKET)
        .upload(storagePath, file.buffer, {
          contentType: file.mimetype,
          cacheControl: '31536000',
          upsert: false,
        });

      if (uploadErr) {
        res.status(500).json({ error: `Không thể tải ảnh lên Supabase Storage: ${uploadErr.message}` });
        return;
      }

      const { data } = supabase.storage.from(SUPABASE_STORAGE_BUCKET).getPublicUrl(storagePath);
      res.json({
        url: data.publicUrl,
        filename,
      });
      return;
    }

    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    fs.writeFileSync(path.join(UPLOADS_DIR, filename), file.buffer);
    res.json({
      url: `/uploads/${path.basename(filename)}`,
      filename,
    });
  } catch (uploadError) {
    res.status(500).json({
      error: uploadError instanceof Error ? uploadError.message : 'Upload ảnh thất bại.',
    });
  }
}
