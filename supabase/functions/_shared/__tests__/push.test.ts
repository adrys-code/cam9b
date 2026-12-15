import {
  buildFcmMessage,
  createFcmClient,
  FCM_SCOPE,
  isStaleTokenError,
  parseServiceAccount,
  pushTextFromSubject,
  signServiceAccountJwt,
} from '../push';

// WebCrypto only (no Node APIs), the same the Edge Functions have.
const subtle = globalThis.crypto.subtle;
const ALG = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
const sa = { project_id: 'cam9b-test', client_email: 'push@cam9b-test.iam.gserviceaccount.com', private_key: '' };
let publicKey: CryptoKey;

const fromB64url = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};
const b64urlJson = (s: string) => JSON.parse(new TextDecoder().decode(fromB64url(s)));

beforeAll(async () => {
  const pair = (await subtle.generateKey(ALG, true, ['sign', 'verify'])) as CryptoKeyPair;
  publicKey = pair.publicKey;
  const der = new Uint8Array(await subtle.exportKey('pkcs8', pair.privateKey));
  const b64 = btoa(String.fromCharCode(...der));
  sa.private_key = `-----BEGIN PRIVATE KEY-----\n${b64.match(/.{1,64}/g)!.join('\n')}\n-----END PRIVATE KEY-----\n`;
});

describe('parseServiceAccount', () => {
  it('reads the service-account JSON from the secret', () => {
    expect(parseServiceAccount(JSON.stringify({ ...sa, type: 'service_account' }))).toEqual(sa);
  });
  it('is null when the secret is missing or broken, so push is skipped', () => {
    expect(parseServiceAccount(undefined)).toBeNull();
    expect(parseServiceAccount('')).toBeNull();
    expect(parseServiceAccount('{not json')).toBeNull();
    expect(parseServiceAccount(JSON.stringify({ project_id: 'x' }))).toBeNull();
  });
});

describe('pushTextFromSubject', () => {
  it('uses the email subject without the club prefix as the body', () => {
    expect(pushTextFromSubject('CAM 9B · Nova reserva de «Corda»')).toEqual({ title: 'CAM 9B', body: 'Nova reserva de «Corda»' });
    expect(pushTextFromSubject('Hola')).toEqual({ title: 'CAM 9B', body: 'Hola' });
  });
});

describe('buildFcmMessage', () => {
  it('builds an FCM v1 notification on the app channel with the route as data', () => {
    expect(buildFcmMessage('tok', { title: 'CAM 9B', body: 'Hola', url: '/events/e1' })).toEqual({
      message: {
        token: 'tok',
        notification: { title: 'CAM 9B', body: 'Hola' },
        data: { url: '/events/e1' },
        android: { priority: 'HIGH', notification: { channel_id: 'default' } },
      },
    });
  });
});

describe('isStaleTokenError', () => {
  const err = (status: number, code: string, extra: object = {}) => ({
    error: { status: code, details: [{ '@type': 'type.googleapis.com/google.firebase.fcm.v1.FcmError', errorCode: code }], ...extra },
  });

  it('drops tokens FCM reports as unregistered', () => {
    expect(isStaleTokenError(404, err(404, 'UNREGISTERED'))).toBe(true);
  });

  it('drops tokens FCM rejects as invalid', () => {
    expect(isStaleTokenError(400, err(400, 'INVALID_ARGUMENT', { message: 'The registration token is not a valid FCM registration token' }))).toBe(
      true,
    );
  });

  it('keeps tokens on other invalid-argument errors (a payload bug must not wipe every token)', () => {
    expect(isStaleTokenError(400, err(400, 'INVALID_ARGUMENT', { message: 'Invalid JSON payload received' }))).toBe(false);
  });

  it('keeps tokens on auth, quota and server errors', () => {
    expect(isStaleTokenError(401, err(401, 'UNAUTHENTICATED'))).toBe(false);
    expect(isStaleTokenError(429, err(429, 'QUOTA_EXCEEDED'))).toBe(false);
    expect(isStaleTokenError(503, err(503, 'UNAVAILABLE'))).toBe(false);
    expect(isStaleTokenError(500, null)).toBe(false);
  });
});

describe('signServiceAccountJwt', () => {
  it('signs an RS256 JWT for the FCM scope that the service account key verifies', async () => {
    const jwt = await signServiceAccountJwt(sa, 1_800_000_000, subtle);
    const [h, c, s] = jwt.split('.');
    expect(b64urlJson(h)).toEqual({ alg: 'RS256', typ: 'JWT' });
    expect(b64urlJson(c)).toEqual({
      iss: sa.client_email,
      scope: FCM_SCOPE,
      aud: 'https://oauth2.googleapis.com/token',
      iat: 1_800_000_000,
      exp: 1_800_003_600,
    });
    const ok = await subtle.verify(ALG, publicKey, fromB64url(s) as BufferSource, new TextEncoder().encode(`${h}.${c}`) as BufferSource);
    expect(ok).toBe(true);
  });
});

describe('createFcmClient', () => {
  type Call = { url: string; init: { method?: string; headers?: Record<string, string>; body?: string } };
  function fakeFetch(sendResults: Record<string, { status: number; body: unknown }>) {
    const calls: Call[] = [];
    const fetch = jest.fn(async (url: string, init: Call['init']) => {
      calls.push({ url, init });
      if (url === 'https://oauth2.googleapis.com/token') {
        return { ok: true, status: 200, json: async () => ({ access_token: 'ya29.token', expires_in: 3599 }) };
      }
      const token = JSON.parse(init.body ?? '{}').message.token as string;
      const r = sendResults[token] ?? { status: 200, body: { name: 'projects/x/messages/1' } };
      return { ok: r.status < 300, status: r.status, json: async () => r.body };
    });
    return { fetch, calls };
  }

  it('gets an OAuth token once and sends one message per token', async () => {
    const { fetch, calls } = fakeFetch({});
    const fcm = createFcmClient(sa, { fetch: fetch as never, subtle, now: () => 1_800_000_000_000 });
    const notice = { title: 'CAM 9B', body: 'Hola', url: '/material' };
    expect(await fcm.send(['a', 'b'], notice)).toEqual({ sent: 2, stale: [] });
    expect(await fcm.send(['c'], notice)).toEqual({ sent: 1, stale: [] });

    const tokenCalls = calls.filter((c) => c.url === 'https://oauth2.googleapis.com/token');
    expect(tokenCalls).toHaveLength(1);
    const form = new URLSearchParams(tokenCalls[0].init.body);
    expect(form.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:jwt-bearer');
    expect(form.get('assertion')?.split('.')).toHaveLength(3);

    const sends = calls.filter((c) => c.url !== 'https://oauth2.googleapis.com/token');
    expect(sends.map((c) => c.url)).toEqual(Array(3).fill('https://fcm.googleapis.com/v1/projects/cam9b-test/messages:send'));
    expect(sends[0].init.headers?.Authorization).toBe('Bearer ya29.token');
    expect(JSON.parse(sends[0].init.body ?? '').message.data).toEqual({ url: '/material' });
  });

  it('reports stale tokens and keeps going after a failed send', async () => {
    const { fetch } = fakeFetch({
      gone: { status: 404, body: { error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } } },
      busy: { status: 503, body: { error: { status: 'UNAVAILABLE' } } },
    });
    const fcm = createFcmClient(sa, { fetch: fetch as never, subtle, now: () => 1_800_000_000_000 });
    expect(await fcm.send(['gone', 'busy', 'ok'], { title: 'CAM 9B', body: 'x', url: '/' })).toEqual({ sent: 1, stale: ['gone'] });
  });

  it('sends nothing to an empty list (no OAuth call)', async () => {
    const { fetch } = fakeFetch({});
    const fcm = createFcmClient(sa, { fetch: fetch as never, subtle, now: () => 0 });
    expect(await fcm.send([], { title: 'CAM 9B', body: 'x', url: '/' })).toEqual({ sent: 0, stale: [] });
    expect(fetch).not.toHaveBeenCalled();
  });
});
