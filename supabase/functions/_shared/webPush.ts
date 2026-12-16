// Pure module (no Deno/Node APIs: fetch and WebCrypto are passed in) so it runs in the Edge
// Functions and in Jest. Sends standard Web Push (RFC 8030) to the web app installed on iPhone,
// Mac or desktop browsers: payload encrypted with aes128gcm (RFC 8291) and the server identified
// with VAPID (RFC 8292). Keys: secrets VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (scripts/vapid-keys.mjs).
// The Deno side (env, database) is in pushSender.ts.
import type { PushNotice } from './push.ts';

/** Raw P-256 public point and private scalar, base64url, plus the contact the push services see. */
export type VapidKeys = { publicKey: string; privateKey: string; subject: string };
/** What the browser's PushSubscription.toJSON() gives; stored as the token in push_tokens. */
export type WebSubscription = { endpoint: string; keys: { p256dh: string; auth: string } };

type Subtle = Pick<SubtleCrypto, 'importKey' | 'sign' | 'deriveBits' | 'encrypt' | 'generateKey' | 'exportKey'>;
type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: Uint8Array },
) => Promise<{ ok: boolean; status: number }>;

const RECORD_SIZE = 4096;
const TTL_SECONDS = 24 * 3600;

const utf8 = (s: string) => new TextEncoder().encode(s);
const toB64url = (bytes: Uint8Array) => {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64url = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

/** The VAPID keys from the secrets, or null (missing: web push is skipped). */
export function parseVapidKeys(
  publicKey: string | undefined | null,
  privateKey: string | undefined | null,
  subject: string | undefined | null,
  siteUrl: string,
): VapidKeys | null {
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject: subject || siteUrl };
}

/** The subscription stored as a web token, or null when the token is not one (or not https). */
export function parseSubscription(token: string): WebSubscription | null {
  try {
    const j = JSON.parse(token) as Partial<WebSubscription>;
    const p256dh = j.keys?.p256dh;
    const auth = j.keys?.auth;
    if (typeof j.endpoint !== 'string' || !j.endpoint.startsWith('https://')) return null;
    if (typeof p256dh !== 'string' || typeof auth !== 'string') return null;
    return { endpoint: j.endpoint, keys: { p256dh, auth } };
  } catch {
    return null;
  }
}

async function hkdf(subtle: Subtle, salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number) {
  const key = await subtle.importKey('raw', ikm as BufferSource, 'HKDF', false, ['deriveBits']);
  const bits = await subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: salt as BufferSource, info: info as BufferSource },
    key,
    length * 8,
  );
  return new Uint8Array(bits);
}

/**
 * Encrypts one push message for a subscription (RFC 8291, a single aes128gcm record). The server
 * key pair and salt are fresh each call unless given (the tests pin them to the RFC example).
 */
export async function encryptPayload(
  plaintext: Uint8Array,
  keys: WebSubscription['keys'],
  opts: { subtle: Subtle; server?: { publicKey: Uint8Array; privateKey: CryptoKey }; salt?: Uint8Array },
): Promise<Uint8Array> {
  const { subtle } = opts;
  let server = opts.server;
  if (!server) {
    const pair = (await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
    server = { publicKey: new Uint8Array(await subtle.exportKey('raw', pair.publicKey)), privateKey: pair.privateKey };
  }
  const salt = opts.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const uaPublic = fromB64url(keys.p256dh);
  const authSecret = fromB64url(keys.auth);

  const uaKey = await subtle.importKey('raw', uaPublic as BufferSource, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: uaKey }, server.privateKey, 256));
  const ikm = await hkdf(subtle, authSecret, ecdh, concat(utf8('WebPush: info\0'), uaPublic, server.publicKey), 32);
  const cek = await hkdf(subtle, salt, ikm, utf8('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(subtle, salt, ikm, utf8('Content-Encoding: nonce\0'), 12);

  const aes = await subtle.importKey('raw', cek as BufferSource, 'AES-GCM', false, ['encrypt']);
  // The last (and only) record ends with the 0x02 padding delimiter.
  const record = concat(plaintext, new Uint8Array([2]));
  const ciphertext = new Uint8Array(
    await subtle.encrypt({ name: 'AES-GCM', iv: nonce as BufferSource }, aes, record as BufferSource),
  );
  const header = new Uint8Array(21);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, RECORD_SIZE);
  header[20] = server.publicKey.length;
  return concat(header, server.publicKey, ciphertext);
}

/** The `Authorization: vapid t=<ES256 JWT>, k=<public key>` header for an endpoint (RFC 8292). */
export async function vapidAuthorization(endpoint: string, vapid: VapidKeys, nowSec: number, subtle: Subtle) {
  const pub = fromB64url(vapid.publicKey);
  const key = await subtle.importKey(
    'jwk',
    { kty: 'EC', crv: 'P-256', d: vapid.privateKey, x: toB64url(pub.slice(1, 33)), y: toB64url(pub.slice(33, 65)) },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
  const header = toB64url(utf8(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = toB64url(
    utf8(JSON.stringify({ aud: new URL(endpoint).origin, exp: nowSec + 12 * 3600, sub: vapid.subject })),
  );
  const sig = await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, utf8(`${header}.${claims}`) as BufferSource);
  return `vapid t=${header}.${claims}.${toB64url(new Uint8Array(sig))}, k=${vapid.publicKey}`;
}

/** Web Push client for one VAPID key pair, with the same shape as the FCM client. */
export function createWebPushClient(vapid: VapidKeys, deps: { fetch: FetchLike; subtle: Subtle; now: () => number }) {
  /** Sends one notice to every subscription. Gone (404/410) or unreadable ones come back as stale. */
  async function send(tokens: string[], notice: PushNotice): Promise<{ sent: number; stale: string[] }> {
    let sent = 0;
    const stale: string[] = [];
    const payload = utf8(JSON.stringify(notice));
    for (const token of tokens) {
      const sub = parseSubscription(token);
      if (!sub) {
        stale.push(token);
        continue;
      }
      try {
        const body = await encryptPayload(payload, sub.keys, { subtle: deps.subtle });
        const res = await deps.fetch(sub.endpoint, {
          method: 'POST',
          headers: {
            Authorization: await vapidAuthorization(sub.endpoint, vapid, Math.floor(deps.now() / 1000), deps.subtle),
            'Content-Encoding': 'aes128gcm',
            'Content-Type': 'application/octet-stream',
            TTL: String(TTL_SECONDS),
            Urgency: 'high',
          },
          body,
        });
        if (res.ok) sent++;
        else if (res.status === 404 || res.status === 410) stale.push(token);
        else console.warn('[push] web push failed', res.status, new URL(sub.endpoint).origin);
      } catch (e) {
        console.warn('[push] web push error', e);
      }
    }
    return { sent, stale };
  }

  return { send };
}
