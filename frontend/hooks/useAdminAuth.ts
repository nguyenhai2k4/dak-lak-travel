import { useContext } from 'react';
import { AdminAuthContext, type AdminAuthContextValue } from '../stores/AdminAuthContext';

export function useAdminAuth(): AdminAuthContextValue {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error('useAdminAuth must be used inside AdminLayout');
  return ctx;
}
