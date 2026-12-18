import { useEffect, useState } from 'react';

import { useAuth } from '@/auth/AuthProvider';

/**
 * Whether the signed-in non-soci has already sent a membership request that waits for the junta:
 * then «Fer-me soci» / «Vull ser soci» are hidden (they would only lead back to a sent request).
 * False while loading, for visitors and for socis. The API is loaded lazily so the public header
 * does not pull in the Supabase client where it never needs it.
 */
export function usePendingRequest(): boolean {
  const { role, profile } = useAuth();
  const userId = role === 'user' ? (profile?.id ?? null) : null;
  const [pending, setPending] = useState<{ userId: string; value: boolean } | null>(null);
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    Promise.resolve()
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- lazy on purpose (see above)
      .then(() => (require('./api') as typeof import('./api')).getMyLatestRequest(userId))
      .then((r) => alive && setPending({ userId, value: r?.status === 'pending' }))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [userId]);
  return !!userId && pending?.userId === userId && pending.value;
}
