import { type NextFunction, type Request, type Response } from 'express';
import { handleServiceError } from '../middleware/errorHandler.ts';
import { getPublicPostBySlug, listPublicPosts } from '../services/cms/postsService.ts';
import { type Language } from '../../shared/types/index.ts';

export async function listPublicPostsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const lang: Language = req.query.lang === 'en' ? 'en' : 'vi';
    const section = typeof req.query.section === 'string' ? req.query.section : undefined;
    res.json({
      posts: await listPublicPosts(lang, section),
    });
  } catch (err) {
    next(err);
  }
}

export async function getPublicPostBySlugHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const slug = String(req.params.slug || '').trim();
    const lang: Language = req.query.lang === 'en' ? 'en' : 'vi';
    const isPreview = req.query.preview === '1';
    const result = await getPublicPostBySlug(slug, lang, isPreview, req.authUser);
    res.json(result);
  } catch (err) {
    handleServiceError(res, next, err);
  }
}
