import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { resolveLocale, setLanguage } from '@/i18n';
import type { Database } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export type Profile = Database['public']['Tables']['profiles']['Row'];
export type Role = 'anon' | 'user' | 'member' | 'admin';

type AuthState = {
  session: Session | null;
  profile: Profile | null;
  role: Role;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  // The profile together with the user it was loaded for: a new session counts as loading until
  // its own profile lands, so a fresh login is never briefly a plain "user".
  const [loaded, setLoaded] = useState<{ userId: string | null; profile: Profile | null } | null>(null);
  const [starting, setStarting] = useState(true);
  const latestUser = useRef<string | null>(null);

  const loadProfile = useCallback(async (userId: string | undefined) => {
    latestUser.current = userId ?? null;
    if (!userId) {
      setLoaded({ userId: null, profile: null });
      return;
    }
    let data: Profile | null = null;
    try {
      data = (await supabase.from('profiles').select('*').eq('id', userId).single()).data ?? null;
    } finally {
      // A slower load for a previous user must not overwrite the current one.
      if (latestUser.current === userId) {
        setLoaded({ userId, profile: data });
        // Remembered too, so the next visit starts in it instead of switching once this loads.
        if (data?.language) setLanguage(resolveLocale([data.language])).catch(() => undefined);
      }
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      try {
        await loadProfile(data.session?.user.id);
      } finally {
        setStarting(false);
      }
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      // Defer DB calls out of the auth callback (supabase-js recommendation).
      setTimeout(() => loadProfile(next?.user.id), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, [loadProfile]);

  const userId = session?.user.id ?? null;
  const profileReady = loaded !== null && loaded.userId === userId;
  const profile = profileReady ? loaded.profile : null;
  const loading = starting || (session !== null && !profileReady);

  const value = useMemo<AuthState>(
    () => ({
      session,
      profile,
      role: session ? ((profile?.role as Role | undefined) ?? 'user') : 'anon',
      loading,
      signOut: async () => {
        await supabase.auth.signOut();
      },
      refreshProfile: () => loadProfile(session?.user.id),
    }),
    [session, profile, loading, loadProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

const rank: Record<Role, number> = { anon: 0, user: 1, member: 2, admin: 3 };
export function hasRole(role: Role, min: Exclude<Role, 'anon'>): boolean {
  return rank[role] >= rank[min];
}
