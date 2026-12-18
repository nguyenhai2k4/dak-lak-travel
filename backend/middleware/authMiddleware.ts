import { type NextFunction, type Request, type Response } from 'express';
import { getAuthUserFromRequest } from '../services/auth/authService.ts';

export async function attachOptionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    req.authUser = (await getAuthUserFromRequest(req)) || undefined;
    next();
  } catch (err) {
    next(err);
  }
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await getAuthUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Vui lòng đăng nhập để truy cập cổng quản trị.' });
      return;
    }
    req.authUser = user;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Chưa xác thực người dùng.' });
    return;
  }
  if (req.authUser.role !== 'admin') {
    res.status(403).json({ error: 'Chỉ quản trị viên (Admin) mới có quyền thực hiện thao tác này.' });
    return;
  }
  next();
}
