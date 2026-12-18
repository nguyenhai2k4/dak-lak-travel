import { type NextFunction, type Request, type Response } from 'express';
import { handleServiceError } from '../middleware/errorHandler.ts';
import {
  createAdminPost,
  deleteAdminPost,
  getAdminPostByIdOrSlug,
  getCmsStatsAndContext,
  listAdminPosts,
  reorderAdminPosts,
  retranslateAdminPost,
  reviewAdminPost,
  saveCustomTranslation,
  submitAdminPost,
  updateAdminPost,
} from '../services/cms/postsService.ts';

export async function getPostsContext(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const section = typeof req.query.section === 'string' ? req.query.section : undefined;
    res.json(await getCmsStatsAndContext(section));
  } catch (err) {
    handleServiceError(res, next, err);
  }
}

export async function listPosts(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const posts = await listAdminPosts(req.authUser!, {
      section: typeof req.query.section === 'string' ? req.query.section : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      slug: typeof req.query.slug === 'string' ? req.query.slug : undefined,
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
    });
    res.json({ posts });
  } catch (err) {
    handleServiceError(res, next, err);
  }
}

export async function getPost(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const post = await getAdminPostByIdOrSlug(req.authUser!, String(req.params.id));
    res.json({ post });
  } catch (err) {
    handleServiceError(res, next, err);
  }
}

export async function createPost(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const post = await createAdminPost(req.authUser!, (req.body || {}) as Record<string, unknown>);
    res.status(201).json({ post });
  } catch (err) {
    handleServiceError(res, next, err);
  }
}

export async function updatePost(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const post = await updateAdminPost(
      req.authUser!,
      Number(req.params.id),
      (req.body || {}) as Record<string, unknown>
    );
    res.json({ post });
  } catch (err) {
    handleServiceError(res, next, err);
  }
}

export async function submitPost(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const post = await submitAdminPost(req.authUser!, Number(req.params.id));
    res.json({ post });
  } catch (err) {
    handleServiceError(res, next, err);
  }
}

export async function reviewPost(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const post = await reviewAdminPost(
      req.authUser!,
      Number(req.params.id),
      String(req.body?.action || ''),
      String(req.body?.reviewNote || '')
    );
    res.json({ post });
  } catch (err) {
    handleServiceError(res, next, err);
  }
}

export async function retranslatePost(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const post = await retranslateAdminPost(req.authUser!, Number(req.params.id));
    res.json({ post });
  } catch (err) {
    handleServiceError(res, next, err);
  }
}

export async function savePostTranslation(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const post = await saveCustomTranslation(
      req.authUser!,
      Number(req.params.id),
      (req.body || {}) as Record<string, unknown>
    );
    res.json({ post });
  } catch (err) {
    handleServiceError(res, next, err);
  }
}

export async function reorderPosts(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await reorderAdminPosts(req.authUser!, req.body?.section, req.body?.orderedIds);
    res.json({ ok: true });
  } catch (err) {
    handleServiceError(res, next, err);
  }
}

export async function deletePost(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    await deleteAdminPost(req.authUser!, Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    handleServiceError(res, next, err);
  }
}
