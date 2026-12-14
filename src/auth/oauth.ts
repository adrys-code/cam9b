import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';

WebBrowser.maybeCompleteAuthSession();

export function authRedirectUrl(): string {
  return Platform.OS === 'web' ? `${env.siteUrl}/auth/callback` : 'cam9b://auth/callback';
}

// Email links (confirm, reset) always open the web callback: it verifies a token_hash,
// so they work even when opened on a different device than the one that asked.
export function emailRedirectUrl(): string {
  return `${env.siteUrl}/auth/callback`;
}

export async function signInWithGoogle(): Promise<{ error: unknown | null }> {
  const redirectTo = authRedirectUrl();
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
  return { error: exchangeError };
}
