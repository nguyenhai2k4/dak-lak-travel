import { type NextFunction, type Request, type Response } from 'express';
import { handleServiceError } from '../middleware/errorHandler.ts';
import { createUser, listUsers, updateUser } from '../services/cms/usersService.ts';

export async function listUsersHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    res.json({ users: await listUsers(req.authUser!) });
  } catch (err) {
    handleServiceError(res, next, err);
  }
}

export async function createUserHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await createUser(req.authUser!, req.body || {});
    res.status(201).json({ user });
  } catch (err) {
    handleServiceError(res, next, err);
  }
}

export async function updateUserHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await updateUser(req.authUser!, Number(req.params.id), req.body || {});
    res.json({ user });
  } catch (err) {
    handleServiceError(res, next, err);
  }
}
