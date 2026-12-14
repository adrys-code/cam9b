import { router } from 'expo-router';
import { useEffect } from 'react';

import { hasRole, useAuth, type Role } from './AuthProvider';

export function useRequireRole(min: Exclude<Role, 'anon'>): { allowed: boolean; loading: boolean } {
  const { role, loading } = useAuth();
  const allowed = hasRole(role, min);
  useEffect(() => {
    if (loading || allowed) return;
    router.replace(role === 'anon' ? '/login' : '/');
  }, [loading, allowed, role]);
  return { allowed, loading };
}
