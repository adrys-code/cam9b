export type CallbackParams = { code?: string; token_hash?: string; type?: string; next?: string };
type OtpType = 'email' | 'signup' | 'recovery' | 'email_change' | 'invite';
export type CallbackPlan =
  | { kind: 'verify'; tokenHash: string; type: OtpType; next: string }
  | { kind: 'exchange'; code: string; next: string }
  | { kind: 'go'; next: string }
  | { kind: 'fail' };

const OTP_TYPES: readonly string[] = ['email', 'signup', 'recovery', 'email_change', 'invite'];

// Only same-site paths: a single leading "/", no backslash (browsers read "/\" as "//"),
// no whitespace or control characters (browsers strip them, so "/\t/x" would become "//x").
export function safeNext(next: unknown): string {
  if (typeof next !== 'string' || !next.startsWith('/') || next.startsWith('//')) return '/';
  if (/[\\\s\u0000-\u001f\u007f]/.test(next)) return '/';
  return next;
}

// Where to go once the callback succeeded. A sign-up from the one-step join form carries its
// request in the user metadata (the database already created it on confirmation), so a plain
// email confirmation (token_hash link from our templates, or a PKCE code from Supabase's default
// one) lands on /membership, which shows the request as pending.
export function landingFor(plan: Exclude<CallbackPlan, { kind: 'fail' }>, userMeta: unknown): string {
  const confirming = (plan.kind === 'verify' && (plan.type === 'email' || plan.type === 'signup')) || plan.kind === 'exchange';
  if (confirming && plan.next === '/' && hasJoin(userMeta)) return '/membership';
  return plan.next;
}

function hasJoin(meta: unknown): boolean {
  const join = (meta as { join?: unknown } | null | undefined)?.join;
  return typeof join === 'object' && join !== null;
}

// Decides what the /auth/callback route does. token_hash links come from our email
// templates and work on any device; codes come from OAuth (PKCE, same device).
export function planCallback(params: CallbackParams, hasSession: boolean): CallbackPlan {
  if (params.token_hash) {
    if (!params.type || !OTP_TYPES.includes(params.type)) return { kind: 'fail' };
    const type = params.type as OtpType;
    // A recovery or an invite (signed up by the admins) ends choosing a password.
    const next = type === 'recovery' || type === 'invite' ? '/reset-password' : safeNext(params.next);
    return { kind: 'verify', tokenHash: params.token_hash, type, next };
  }
  if (params.code) {
    return hasSession ? { kind: 'go', next: safeNext(params.next) } : { kind: 'exchange', code: params.code, next: safeNext(params.next) };
  }
  return { kind: 'fail' };
}
