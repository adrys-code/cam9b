import { env } from '@/lib/env';

/**
 * Public URL of an avatar in the `avatars` storage bucket (same shape as supabase-js
 * `storage.from('avatars').getPublicUrl(path)`), built without the client so light UI like the
 * header can use it.
 */
export function avatarUrl(path: string | null, version?: string): string | null {
  if (!path) return null;
  const base = `${env.supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/public/avatars/${path.replace(/^\/+/, '')}`;
  return version ? `${base}?v=${encodeURIComponent(version)}` : base;
}

/** Up to two initials from the full name, or the email's first letter. */
export function initialsFor(fullName: string | null | undefined, email?: string | null): string {
  const fromName = (fullName ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
  return fromName || (email?.trim()[0]?.toUpperCase() ?? '');
}
