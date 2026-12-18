import { createContext } from 'react';
import type { CmsUser } from '../../shared/types';

export interface AdminAuthContextValue {
  user: CmsUser;
  logout: () => Promise<void>;
}

export const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);
