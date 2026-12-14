import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { safeNext } from '@/auth/callback';
import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';

WebBrowser.maybeCompleteAuthSession();

// `next` rides on the OAuth return as a query param. The allow-list accepts it: prod has
// `https://cam9b.pages.dev/**` and `cam9b://auth/callback**` (docs/RUNBOOK.md).
export function authRedirectUrl(next?: string): string {
  const base = Platform.OS === 'web' ? `${env.siteUrl}/auth/callback` : 'cam9b://auth/callback';
  const safe = safeNext(next);
  return safe === '/' ? base : `${base}?next=${encodeURIComponent(safe)}`;
}

// Email links (confirm, reset) always open the web callback: it verifies a token_hash,
// so they work even when opened on a different device than the one that asked.
export function emailRedirectUrl(): string {
  return `${env.siteUrl}/auth/callback`;
}

// signedIn: true only when the native in-app flow finished with a session (the web flow
// leaves the page and comes back through /auth/callback).
export async function signInWithGoogle(next?: string): Promise<{ error: unknown | null; signedIn?: boolean }> {
  const redirectTo = authRedirectUrl(next);
  if (Platform.OS === 'web') {
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
    return { error };
  }
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error || !data.url) return { error };
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return { error: null };
  const code = new URL(result.url).searchParams.get('code');
  if (!code) return { error: new Error('missing code') };
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  return { error: exchangeError, signedIn: !exchangeError };
}
