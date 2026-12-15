// The club's iCalendar feed on the site itself (/calendari.ics, functions/calendari.ics.ts): a thin
// proxy of the calendar-feed Supabase Edge Function, so subscribe dialogs show cam9b.pages.dev and
// not the Supabase project URL. Pure (fetch is injected) so Jest covers it; the Pages Function only
// wires in the config. The old Supabase URL keeps working for existing subscribers.
// Also the members' personal feed (/calendari-socis.ics?k=<token>, functions/calendari-socis.ics.ts),
// which proxies calendar-feed-members with the token in a header and is never cached publicly.
import { CALENDAR_TOKEN_HEADER, isCalendarToken } from '../supabase/functions/_shared/memberCalendar.ts';

export const CALENDAR_FEED_FUNCTION = 'calendar-feed';
export const MEMBER_CALENDAR_FEED_FUNCTION = 'calendar-feed-members';

const TIMEOUT_MS = 10_000;

/** GET <supabase>/functions/v1/calendar-feed. The function is deployed with --no-verify-jwt; the
 *  anon key (public, as in the web bundle) is sent anyway, as a local `supabase functions serve`
 *  verifies JWTs by default. */
export function calendarFeedRequest(
  supabaseUrl: string,
  anonKey: string,
  { fn = CALENDAR_FEED_FUNCTION, token }: { fn?: string; token?: string } = {},
): { url: string; init: RequestInit } {
  const headers: Record<string, string> = { Accept: 'text/calendar' };
  if (anonKey) Object.assign(headers, { apikey: anonKey, Authorization: `Bearer ${anonKey}` });
  if (token) headers[CALENDAR_TOKEN_HEADER] = token;
  return { url: `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/${fn}`, init: { method: 'GET', headers } };
}

// Upstream down: a short error, not cached, so calendar apps keep their copy and retry later
// (an empty calendar would wipe every subscriber's events).
const unavailable = () =>
  new Response('Calendari no disponible. Torna-ho a provar més tard.\n', {
    status: 502,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });

type Options = { method: string; supabaseUrl: string; anonKey: string; fetch: typeof fetch; timeoutMs?: number };

// Calendar apps poll every few hours; a short cache absorbs bursts.
const PUBLIC_CACHE = 'public, max-age=900';
// A member's feed: browsers/apps may keep it, shared caches (Cloudflare) never, so one member's
// feed is never served to another. Unknown tokens get the same header: nothing tells them apart.
const PRIVATE_CACHE = 'private, max-age=900';

export function serveCalendarFeed(options: Options): Promise<Response> {
  return proxy(options, { cacheControl: PUBLIC_CACHE });
}

/** /calendari-socis.ics?k=<token>: only a well-formed k is passed on; anything else gets the public events. */
export function serveMemberCalendarFeed({ url, ...options }: Options & { url: string }): Promise<Response> {
  let k: string | null = null;
  try {
    k = new URL(url).searchParams.get('k');
  } catch {
    k = null;
  }
  return proxy(options, {
    fn: MEMBER_CALENDAR_FEED_FUNCTION,
    token: isCalendarToken(k) ? k : undefined,
    cacheControl: PRIVATE_CACHE,
    extraHeaders: { 'X-Robots-Tag': 'noindex' },
  });
}

type ProxyOptions = { fn?: string; token?: string; cacheControl: string; extraHeaders?: Record<string, string> };

async function proxy(
  { method, supabaseUrl, anonKey, fetch: fetcher, timeoutMs = TIMEOUT_MS }: Options,
  { fn, token, cacheControl, extraHeaders }: ProxyOptions,
): Promise<Response> {
  if (method !== 'GET' && method !== 'HEAD') return new Response('method not allowed\n', { status: 405, headers: { Allow: 'GET, HEAD' } });
  if (!supabaseUrl) return unavailable();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const { url, init } = calendarFeedRequest(supabaseUrl, anonKey, { fn, token });
    const res = await fetcher(url, { ...init, signal: controller.signal });
    const type = res.headers.get('Content-Type') ?? '';
    if (!res.ok || !type.startsWith('text/calendar')) {
      await res.body?.cancel();
      return unavailable();
    }
    const body = await res.text();
    return new Response(method === 'HEAD' ? null : body, {
      status: res.status,
      headers: {
        'Content-Type': type,
        'Content-Disposition': 'inline; filename="cam9b.ics"',
        'Cache-Control': cacheControl,
        'Access-Control-Allow-Origin': '*',
        ...extraHeaders,
      },
    });
  } catch {
    return unavailable();
  } finally {
    clearTimeout(timer);
  }
}
