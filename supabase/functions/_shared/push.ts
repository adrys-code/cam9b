// Pure module (no Deno/Node APIs: fetch and WebCrypto are passed in) so it runs in the Edge
// Functions and in Jest. Sends Android push notifications with FCM HTTP v1, straight from the
// functions with a Google service account (secret FCM_SERVICE_ACCOUNT): no Expo push service.
// The Deno side (env, database) is in pushSender.ts.

export const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
/** Must match ANDROID_CHANNEL_ID in src/push/registration.ts. */
const ANDROID_CHANNEL_ID = 'default';

export type ServiceAccount = { project_id: string; client_email: string; private_key: string };
/** What a notification shows, and the app route it opens when tapped ("/events/<id>"). */
export type PushNotice = { title: string; body: string; url: string };

type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;
type Subtle = Pick<SubtleCrypto, 'importKey' | 'sign'>;

/** The service-account JSON from the secret, or null (missing or broken: push is skipped). */
export function parseServiceAccount(raw: string | undefined | null): ServiceAccount | null {
  if (!raw) return null;
  try {
    const j = JSON.parse(raw) as Partial<ServiceAccount>;
    if (typeof j.project_id !== 'string' || typeof j.client_email !== 'string' || typeof j.private_key !== 'string') return null;
    return { project_id: j.project_id, client_email: j.client_email, private_key: j.private_key };
  } catch {
    return null;
  }
}

/** A push says what the email subject says: "CAM 9B · X" → title "CAM 9B", body "X". */
export function pushTextFromSubject(subject: string): { title: string; body: string } {
  const prefix = 'CAM 9B · ';
  return { title: 'CAM 9B', body: subject.startsWith(prefix) ? subject.slice(prefix.length) : subject };
}

export function buildFcmMessage(token: string, n: PushNotice) {
  return {
    message: {
      token,
      notification: { title: n.title, body: n.body },
      // FCM data values must be strings.
      data: { url: n.url },
      android: { priority: 'HIGH', notification: { channel_id: ANDROID_CHANNEL_ID } },
    },
  };
}

/**
 * True when FCM says the token itself is dead (app uninstalled, token rotated or malformed), so
 * it should be deleted. INVALID_ARGUMENT counts only when it is about the token: a bad payload
 * returns the same code for every token and must not wipe them all.
 */
export function isStaleTokenError(status: number, body: unknown): boolean {
  const error = (body as { error?: { status?: string; message?: string; details?: { errorCode?: string }[] } } | null)?.error;
  if (!error) return false;
  const codes = [error.status, ...(error.details ?? []).map((d) => d?.errorCode)];
  if (codes.includes('UNREGISTERED')) return true;
  return status === 400 && codes.includes('INVALID_ARGUMENT') && /registration token/i.test(error.message ?? '');
}

const base64url = (bytes: Uint8Array) => {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const utf8 = (s: string) => new TextEncoder().encode(s);

function pemToDer(pem: string): Uint8Array {
  const b64 = pem.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '').replace(/\s+/g, '');
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** The signed RS256 assertion exchanged for an OAuth access token (valid one hour). */
export async function signServiceAccountJwt(sa: ServiceAccount, nowSec: number, subtle: Subtle): Promise<string> {
  const header = base64url(utf8(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claims = base64url(
    utf8(JSON.stringify({ iss: sa.client_email, scope: FCM_SCOPE, aud: TOKEN_URL, iat: nowSec, exp: nowSec + 3600 })),
  );
  const key = await subtle.importKey(
    'pkcs8',
    pemToDer(sa.private_key) as BufferSource,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await subtle.sign('RSASSA-PKCS1-v1_5', key, utf8(`${header}.${claims}`) as BufferSource);
  return `${header}.${claims}.${base64url(new Uint8Array(sig))}`;
}

/** FCM client for one service account. Keeps its OAuth token until shortly before it expires. */
export function createFcmClient(sa: ServiceAccount, deps: { fetch: FetchLike; subtle: Subtle; now: () => number }) {
  let cached: { token: string; expiresAt: number } | null = null;

  async function accessToken(): Promise<string> {
    const now = deps.now();
    if (cached && cached.expiresAt - 60_000 > now) return cached.token;
    const assertion = await signServiceAccountJwt(sa, Math.floor(now / 1000), deps.subtle);
    const res = await deps.fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString(),
    });
    const j = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!res.ok || !j.access_token) throw new Error(`FCM OAuth failed (${res.status})`);
    cached = { token: j.access_token, expiresAt: now + (j.expires_in ?? 3600) * 1000 };
    return cached.token;
  }

  /** Sends one notice to every token. Returns how many went out and which tokens are dead. */
  async function send(tokens: string[], notice: PushNotice): Promise<{ sent: number; stale: string[] }> {
    if (!tokens.length) return { sent: 0, stale: [] };
    const bearer = await accessToken();
    const url = `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`;
    let sent = 0;
    const stale: string[] = [];
    for (const token of tokens) {
      try {
        const res = await deps.fetch(url, {
          method: 'POST',
          headers: { Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(buildFcmMessage(token, notice)),
        });
        if (res.ok) {
          sent++;
          continue;
        }
        const body = await res.json().catch(() => null);
        if (isStaleTokenError(res.status, body)) stale.push(token);
        else console.warn('[push] FCM send failed', res.status, JSON.stringify(body));
      } catch (e) {
        console.warn('[push] FCM send error', e);
      }
    }
    return { sent, stale };
  }

  return { send };
}
