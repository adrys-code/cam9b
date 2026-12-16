import {
  createWebPushClient,
  encryptPayload,
  parseSubscription,
  parseVapidKeys,
  vapidAuthorization,
  type VapidKeys,
} from '../webPush';

// WebCrypto only (no Node APIs), the same the Edge Functions have.
const subtle = globalThis.crypto.subtle;

const fromB64url = (s: string) => {
  const clean = s.replace(/\s+/g, '');
  const bin = atob(clean.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};
const toB64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64urlJson = (s: string) => JSON.parse(new TextDecoder().decode(fromB64url(s)));

/** An ECDSA P-256 key pair as VAPID keys: raw public point and private scalar, base64url. */
async function newVapid(): Promise<VapidKeys & { verifyKey: CryptoKey }> {
  const pair = (await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const raw = new Uint8Array(await subtle.exportKey('raw', pair.publicKey));
  const jwk = await subtle.exportKey('jwk', pair.privateKey);
  return { publicKey: toB64url(raw), privateKey: jwk.d!, subject: 'https://club.example', verifyKey: pair.publicKey };
}

// RFC 8291, section 5 and appendix A: the worked example, byte for byte.
const RFC = {
  plaintext: 'V2hlbiBJIGdyb3cgdXAsIEkgd2FudCB0byBiZSBhIHdhdGVybWVsb24',
  asPublic: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  result: `DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml
    mlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPT
    pK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN`,
};

describe('encryptPayload', () => {
  it('matches the RFC 8291 example (aes128gcm, 4096-byte records)', async () => {
    const pub = fromB64url(RFC.asPublic);
    const privateKey = await subtle.importKey(
      'jwk',
      { kty: 'EC', crv: 'P-256', d: RFC.asPrivate, x: toB64url(pub.slice(1, 33)), y: toB64url(pub.slice(33, 65)) },
      { name: 'ECDH', namedCurve: 'P-256' },
      false,
      ['deriveBits'],
    );
    const body = await encryptPayload(
      fromB64url(RFC.plaintext),
      { p256dh: RFC.uaPublic, auth: RFC.auth },
      { subtle, server: { publicKey: pub, privateKey }, salt: fromB64url(RFC.salt) },
    );
    expect(toB64url(body)).toBe(RFC.result.replace(/\s+/g, ''));
  });

  it('uses a fresh server key and salt each time by default', async () => {
    const ua = (await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
    const keys = { p256dh: toB64url(new Uint8Array(await subtle.exportKey('raw', ua.publicKey))), auth: RFC.auth };
    const a = await encryptPayload(new TextEncoder().encode('hola'), keys, { subtle });
    const b = await encryptPayload(new TextEncoder().encode('hola'), keys, { subtle });
    expect(toB64url(a.slice(0, 16))).not.toBe(toB64url(b.slice(0, 16)));
    expect(toB64url(a.slice(21, 86))).not.toBe(toB64url(b.slice(21, 86)));
  });
});

describe('vapidAuthorization', () => {
  it('signs an ES256 token for the push service origin that the public key verifies', async () => {
    const vapid = await newVapid();
    const header = await vapidAuthorization('https://web.push.apple.com/QGuQyavXutnMH?x=1', vapid, 1_700_000_000, subtle);
    const m = /^vapid t=([^,]+), k=(.+)$/.exec(header);
    expect(m).not.toBeNull();
    const [, jwt, k] = m!;
    expect(k).toBe(vapid.publicKey);
    const [h, c, sig] = jwt.split('.');
    expect(b64urlJson(h)).toEqual({ typ: 'JWT', alg: 'ES256' });
    expect(b64urlJson(c)).toEqual({ aud: 'https://web.push.apple.com', exp: 1_700_000_000 + 12 * 3600, sub: 'https://club.example' });
    const ok = await subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      vapid.verifyKey,
      fromB64url(sig) as BufferSource,
      new TextEncoder().encode(`${h}.${c}`) as BufferSource,
    );
    expect(ok).toBe(true);
  });
});

describe('parseVapidKeys', () => {
  it('needs both keys; the subject defaults to the site', () => {
    expect(parseVapidKeys('pub', 'priv', undefined, 'https://cam9b.pages.dev')).toEqual({
      publicKey: 'pub',
      privateKey: 'priv',
      subject: 'https://cam9b.pages.dev',
    });
    expect(parseVapidKeys('pub', 'priv', 'mailto:club@example.com', 'x')?.subject).toBe('mailto:club@example.com');
    expect(parseVapidKeys('', 'priv', undefined, 'x')).toBeNull();
    expect(parseVapidKeys('pub', undefined, undefined, 'x')).toBeNull();
  });
});

describe('parseSubscription', () => {
  const sub = { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'p', auth: 'a' } };
  it('reads the browser subscription stored as the token', () => {
    expect(parseSubscription(JSON.stringify({ ...sub, expirationTime: null }))).toEqual(sub);
  });
  it('rejects anything else, including non-https endpoints', () => {
    expect(parseSubscription('fcm-token')).toBeNull();
    expect(parseSubscription(JSON.stringify({ ...sub, endpoint: 'http://evil.example/x' }))).toBeNull();
    expect(parseSubscription(JSON.stringify({ endpoint: sub.endpoint }))).toBeNull();
  });
});

describe('createWebPushClient', () => {
  async function client(statuses: number[]) {
    const vapid = await newVapid();
    const calls: { url: string; headers: Record<string, string>; body: Uint8Array }[] = [];
    const fetch = jest.fn(async (url: string, init: { headers: Record<string, string>; body: Uint8Array }) => {
      calls.push({ url, headers: init.headers, body: init.body });
      return { ok: statuses[calls.length - 1] < 300, status: statuses[calls.length - 1] };
    });
    const ua = (await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
    const keys = { p256dh: toB64url(new Uint8Array(await subtle.exportKey('raw', ua.publicKey))), auth: RFC.auth };
    return { push: createWebPushClient(vapid, { fetch, subtle, now: () => 1_700_000_000_000 }), calls, keys };
  }

  it('posts the encrypted notice to each endpoint with VAPID and reports dead subscriptions', async () => {
    const { push, calls, keys } = await client([201, 410, 404, 500]);
    const tokens = ['a', 'b', 'c', 'd'].map((n) => JSON.stringify({ endpoint: `https://push.example/${n}`, keys }));
    const res = await push.send([...tokens, 'not-a-subscription'], { title: 'CAM 9B', body: 'Hola', url: '/events/e1' });
    expect(calls.map((c) => c.url)).toEqual(['a', 'b', 'c', 'd'].map((n) => `https://push.example/${n}`));
    expect(calls[0].headers).toEqual(
      expect.objectContaining({ 'Content-Encoding': 'aes128gcm', TTL: '86400', Urgency: 'high', 'Content-Type': 'application/octet-stream' }),
    );
    expect(calls[0].headers.Authorization).toMatch(/^vapid t=.+, k=.+$/);
    expect(calls[0].body.length).toBeGreaterThan(86);
    expect(res).toEqual({ sent: 1, stale: [tokens[1], tokens[2], 'not-a-subscription'] });
  });

  it('does nothing without subscriptions', async () => {
    const { push, calls } = await client([]);
    expect(await push.send([], { title: 't', body: 'b', url: '/' })).toEqual({ sent: 0, stale: [] });
    expect(calls).toHaveLength(0);
  });
});
