// Web Push in the browser: the installed web app (iPhone/iPad home screen, Mac dock) and desktop
// browsers. The service worker (public/sw.js) shows the notices; the subscription is stored in
// push_tokens as a 'web' token and the Edge Functions send to it (supabase/functions/_shared/webPush.ts).
// Everything browser-specific comes in through BrowserEnv so this module is testable and safe to
// import on native (where browserEnv() is never called).
import { env as appEnv } from '@/lib/env';
import { supabase } from '@/lib/supabase';

/**
 * install: iPhone/iPad in a Safari tab, where push needs the site on the home screen first.
 * off: can subscribe (needs a tap). on: this device gets notices. denied: blocked in the browser.
 */
export type WebPushState = 'unsupported' | 'install' | 'denied' | 'off' | 'on';

type Subscription = { toJSON: () => unknown };
type Registration = {
  pushManager: {
    getSubscription: () => Promise<Subscription | null>;
    subscribe: (o: { userVisibleOnly: boolean; applicationServerKey: Uint8Array }) => Promise<Subscription>;
  };
};

export type BrowserEnv = {
  userAgent: string;
  maxTouchPoints: number;
  /** Opened from the home screen / dock, not a browser tab. */
  standalone: boolean;
  /** Service workers, PushManager and Notification all exist. */
  pushSupported: boolean;
  vapidKey: string;
  permission: () => NotificationPermission;
  requestPermission: () => Promise<NotificationPermission>;
  getRegistration: () => Promise<Registration | undefined>;
  register: (url: string) => Promise<Registration>;
  /** Resolves once the service worker is active: subscribing before that is rejected. */
  ready: () => Promise<unknown>;
  /** Stores the subscription JSON as this device's token. */
  save: (token: string) => Promise<boolean>;
};

const SW_URL = '/sw.js';

function isAppleMobile(e: BrowserEnv): boolean {
  // iPadOS Safari presents itself as a Mac; touch points give it away.
  return /iPhone|iPad|iPod/.test(e.userAgent) || (/Macintosh/.test(e.userAgent) && e.maxTouchPoints > 1);
}

function keyBytes(b64url: string): Uint8Array {
  const bin = atob(b64url.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export async function webPushState(e: BrowserEnv): Promise<WebPushState> {
  try {
    if (!e.pushSupported) return isAppleMobile(e) && !e.standalone ? 'install' : 'unsupported';
    if (!e.vapidKey) return 'unsupported';
    const permission = e.permission();
    if (permission === 'denied') return 'denied';
    const sub = await (await e.getRegistration())?.pushManager.getSubscription();
    return sub && permission === 'granted' ? 'on' : 'off';
  } catch {
    return 'unsupported';
  }
}

/** Rejects when `p` has not settled after `ms`, so the button never spins forever. */
function within<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

/**
 * From a tap (iOS only shows the permission prompt for one): ask, subscribe and save. Every step
 * has a deadline (a prompt left unanswered, a worker that never activates): then it gives up as
 * 'off' and the person can try again.
 */
export async function enableWebPush(
  e: BrowserEnv,
  { permissionTimeoutMs = 60_000, stepTimeoutMs = 15_000 }: { permissionTimeoutMs?: number; stepTimeoutMs?: number } = {},
): Promise<WebPushState> {
  try {
    const permission = await within(e.requestPermission(), permissionTimeoutMs);
    if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';
    const reg = await within(e.register(SW_URL), stepTimeoutMs);
    await within(e.ready(), stepTimeoutMs);
    const sub =
      (await within(reg.pushManager.getSubscription(), stepTimeoutMs)) ??
      (await within(
        reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(e.vapidKey) }),
        stepTimeoutMs,
      ));
    return (await within(e.save(JSON.stringify(sub.toJSON())), stepTimeoutMs)) ? 'on' : 'off';
  } catch {
    return 'off';
  }
}

/** After login: stores this device's existing subscription again (it may belong to another account). */
export async function resyncWebPush(e: BrowserEnv): Promise<string | null> {
  try {
    if (!e.pushSupported || !e.vapidKey || e.permission() !== 'granted') return null;
    const sub = await (await e.getRegistration())?.pushManager.getSubscription();
    if (!sub) return null;
    const token = JSON.stringify(sub.toJSON());
    return (await e.save(token)) ? token : null;
  } catch {
    return null;
  }
}

/** This device's subscription as stored (to remove it on sign-out), or null. */
export async function currentWebToken(e: BrowserEnv): Promise<string | null> {
  try {
    if (!e.pushSupported) return null;
    const sub = await (await e.getRegistration())?.pushManager.getSubscription();
    return sub ? JSON.stringify(sub.toJSON()) : null;
  } catch {
    return null;
  }
}

/** Stores a subscription as this user's 'web' device. */
export async function saveWebToken(token: string): Promise<boolean> {
  const { error } = await supabase.rpc('register_push_token', { p_token: token, p_platform: 'web' });
  return !error;
}

/** The real browser. Only call on the web. */
export function browserEnv(save: (token: string) => Promise<boolean> = saveWebToken): BrowserEnv {
  const nav = navigator as Navigator & { standalone?: boolean };
  const pushSupported = 'serviceWorker' in nav && 'PushManager' in window && 'Notification' in window;
  return {
    userAgent: nav.userAgent,
    maxTouchPoints: nav.maxTouchPoints ?? 0,
    standalone: nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true,
    pushSupported,
    vapidKey: appEnv.vapidPublicKey,
    permission: () => Notification.permission,
    requestPermission: () => Notification.requestPermission(),
    getRegistration: () => nav.serviceWorker.getRegistration('/') as unknown as Promise<Registration | undefined>,
    register: (url) => nav.serviceWorker.register(url) as unknown as Promise<Registration>,
    ready: () => nav.serviceWorker.ready,
    save,
  };
}
