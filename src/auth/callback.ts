export type CallbackParams = { code?: string; token_hash?: string; type?: string; next?: string };
type OtpType = 'email' | 'signup' | 'recovery' | 'email_change' | 'invite';
export type CallbackPlan =
  | { kind: 'verify'; tokenHash: string; type: OtpType; next: string }
  | { kind: 'exchange'; code: string; next: string }
  | { kind: 'go'; next: string }
  | { kind: 'fail' };

const OTP_TYPES: readonly string[] = ['email', 'signup', 'recovery', 'email_change', 'invite'];

export function safeNext(next: unknown): string {
  return typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') ? next : '/';
}

// Decides what the /auth/callback route does. token_hash links come from our email
// templates and work on any device; codes come from OAuth (PKCE, same device).
export function planCallback(params: CallbackParams, hasSession: boolean): CallbackPlan {
  if (params.token_hash) {
    if (!params.type || !OTP_TYPES.includes(params.type)) return { kind: 'fail' };
    const type = params.type as OtpType;
    return { kind: 'verify', tokenHash: params.token_hash, type, next: type === 'recovery' ? '/reset-password' : safeNext(params.next) };
  }
  if (params.code) {
    return hasSession ? { kind: 'go', next: safeNext(params.next) } : { kind: 'exchange', code: params.code, next: safeNext(params.next) };
  }
  return { kind: 'fail' };
}
