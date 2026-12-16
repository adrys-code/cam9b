import { enableWebPush, resyncWebPush, webPushState, type BrowserEnv } from '@/push/webPush';

jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));

const VAPID = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';
const SUB_JSON = { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'p', auth: 'a' } };

function browser(opts: {
  ua?: string;
  touch?: number;
  standalone?: boolean;
  push?: boolean;
  permission?: NotificationPermission;
  ask?: NotificationPermission;
  subscribed?: boolean;
  vapid?: string;
}) {
  let subscription = opts.subscribed ? { toJSON: () => SUB_JSON } : null;
  const subscribe = jest.fn(async () => {
    subscription = { toJSON: () => SUB_JSON };
    return subscription;
  });
  const registration = { pushManager: { getSubscription: async () => subscription, subscribe } };
  const register = jest.fn(async () => registration);
  const save = jest.fn(async () => true);
  const permission = { current: opts.permission ?? 'default' };
  const env: BrowserEnv = {
    userAgent: opts.ua ?? 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15',
    maxTouchPoints: opts.touch ?? 0,
    standalone: opts.standalone ?? false,
    pushSupported: opts.push ?? true,
    vapidKey: opts.vapid ?? VAPID,
    permission: () => permission.current,
    requestPermission: jest.fn(async () => {
      permission.current = opts.ask ?? 'granted';
      return permission.current;
    }),
    getRegistration: async () => (register.mock.calls.length || opts.subscribed ? registration : undefined),
    register,
    ready: async () => undefined,
    save,
  };
  return { env, subscribe, register, save };
}

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';

describe('webPushState', () => {
  it('asks iPhone users to add the site to the home screen first (no push in a Safari tab)', async () => {
    const { env } = browser({ ua: IPHONE, push: false });
    expect(await webPushState(env)).toBe('install');
  });

  it('treats an iPad that says it is a Mac the same way', async () => {
    const { env } = browser({ touch: 5, push: false });
    expect(await webPushState(env)).toBe('install');
  });

  it('is unsupported without Push API on other browsers, or without the server key', async () => {
    expect(await webPushState(browser({ push: false }).env)).toBe('unsupported');
    expect(await webPushState(browser({ vapid: '' }).env)).toBe('unsupported');
  });

  it('is off until this device subscribes, on once it has', async () => {
    expect(await webPushState(browser({ ua: IPHONE, standalone: true }).env)).toBe('off');
    expect(await webPushState(browser({ permission: 'granted', subscribed: true }).env)).toBe('on');
  });

  it('reports a blocked permission', async () => {
    expect(await webPushState(browser({ permission: 'denied' }).env)).toBe('denied');
  });
});

describe('enableWebPush', () => {
  it('asks permission, registers the service worker, subscribes with the server key and saves it', async () => {
    const { env, register, subscribe, save } = browser({ ua: IPHONE, standalone: true });
    expect(await enableWebPush(env)).toBe('on');
    expect(env.requestPermission).toHaveBeenCalled();
    expect(register).toHaveBeenCalledWith('/sw.js');
    const arg = (subscribe.mock.calls[0] as unknown as [{ userVisibleOnly: boolean; applicationServerKey: Uint8Array }])[0];
    expect(arg.userVisibleOnly).toBe(true);
    expect(arg.applicationServerKey).toHaveLength(65);
    expect(arg.applicationServerKey[0]).toBe(4);
    expect(save).toHaveBeenCalledWith(JSON.stringify(SUB_JSON));
  });

  it('subscribes only once the service worker is active (a fresh install would be rejected)', async () => {
    const { env, subscribe } = browser({});
    let activate!: () => void;
    const order: string[] = [];
    env.ready = () => new Promise((r) => (activate = () => (order.push('ready'), r(undefined))));
    subscribe.mockImplementation(async () => {
      order.push('subscribe');
      return { toJSON: () => SUB_JSON };
    });
    const done = enableWebPush(env);
    await new Promise((r) => setTimeout(r, 0));
    expect(subscribe).not.toHaveBeenCalled();
    activate();
    expect(await done).toBe('on');
    expect(order).toEqual(['ready', 'subscribe']);
  });

  it('gives up instead of loading forever when a step never finishes', async () => {
    const { env, save } = browser({});
    env.ready = () => new Promise(() => undefined);
    expect(await enableWebPush(env, { stepTimeoutMs: 20 })).toBe('off');
    expect(save).not.toHaveBeenCalled();
  });

  it('gives up when the permission prompt is never answered', async () => {
    const { env, register } = browser({});
    env.requestPermission = () => new Promise(() => undefined);
    expect(await enableWebPush(env, { permissionTimeoutMs: 20 })).toBe('off');
    expect(register).not.toHaveBeenCalled();
  });

  it('stops when the person says no', async () => {
    const { env, register, save } = browser({ ask: 'denied' });
    expect(await enableWebPush(env)).toBe('denied');
    expect(register).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  it('reports a failure to save as off', async () => {
    const { env, save } = browser({});
    save.mockResolvedValue(false);
    expect(await enableWebPush(env)).toBe('off');
  });

  it('never throws', async () => {
    const { env, register } = browser({});
    register.mockRejectedValue(new Error('SecurityError'));
    expect(await enableWebPush(env)).toBe('off');
  });
});

describe('resyncWebPush', () => {
  it('saves an existing subscription again after login, without asking anything', async () => {
    const { env, save } = browser({ permission: 'granted', subscribed: true });
    expect(await resyncWebPush(env)).toBe(JSON.stringify(SUB_JSON));
    expect(save).toHaveBeenCalledWith(JSON.stringify(SUB_JSON));
    expect(env.requestPermission).not.toHaveBeenCalled();
  });

  it('does nothing when this device never subscribed', async () => {
    const { env, save, register } = browser({ permission: 'default' });
    expect(await resyncWebPush(env)).toBeNull();
    expect(save).not.toHaveBeenCalled();
    expect(register).not.toHaveBeenCalled();
  });
});
