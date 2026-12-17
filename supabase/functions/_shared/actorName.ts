// Pure module (no Deno/Node APIs) so it runs in the Edge Functions and in Jest.
// The name a notice uses for the person who caused it ("Adrian ha reservat «X»").

const beforeAt = (s: string) => s.split('@')[0].trim();

/**
 * The first word of `fullName`; else the part of `email` before the @; else ''. Never a whole
 * email address, even when one was stored as the name.
 */
export function actorFirstName(fullName: string | null | undefined, email?: string | null): string {
  const first = (fullName ?? '').trim().split(/\s+/)[0] ?? '';
  const fromName = first.includes('@') ? beforeAt(first) : first;
  if (fromName) return fromName;
  return email ? beforeAt(email.trim()) : '';
}
