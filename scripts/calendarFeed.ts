// The club's iCalendar feed on the site itself (/calendari.ics, functions/calendari.ics.ts): a thin
// proxy of the calendar-feed Supabase Edge Function, so subscribe dialogs show cam9b.pages.dev and
// not the Supabase project URL. Pure (fetch is injected) so Jest covers it; the Pages Function only
// wires in the config. The old Supabase URL keeps working for existing subscribers.

export const CALENDAR_FEED_FUNCTION = 'calendar-feed';

const TIMEOUT_MS = 10_000;

/** GET <supabase>/functions/v1/calendar-feed. The function is deployed with --no-verify-jwt; the
 *  anon key (public, as in the web bundle) is sent anyway, as a local `supabase functions serve`
 *  verifies JWTs by default. */
export function calendarFeedRequest(supabaseUrl: string, anonKey: string): { url: string; init: RequestInit } {
  const headers: Record<string, string> = { Accept: 'text/calendar' };
  if (anonKey) Object.assign(headers, { apikey: anonKey, Authorization: `Bearer ${anonKey}` });
  return { url: `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/${CALENDAR_FEED_FUNCTION}`, init: { method: 'GET', headers } };
}

// Upstream down: a short error, not cached, so calendar apps keep their copy and retry later
// (an empty calendar would wipe every subscriber's events).
const unavailable = () =>
  new Response('Calendari no disponible. Torna-ho a provar més tard.\n', {
    status: 502,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });

type Options = { method: string; supabaseUrl: string; anonKey: string; fetch: typeof fetch; timeoutMs?: number };

export async function serveCalendarFeed({ method, supabaseUrl, anonKey, fetch: fetcher, timeoutMs = TIMEOUT_MS }: Options): Promise<Response> {
  if (method !== 'GET' && method !== 'HEAD') return new Response('method not allowed\n', { status: 405, headers: { Allow: 'GET, HEAD' } });
  if (!supabaseUrl) return unavailable();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const { url, init } = calendarFeedRequest(supabaseUrl, anonKey);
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
        // Calendar apps poll every few hours; a short cache absorbs bursts.
        'Cache-Control': 'public, max-age=900',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch {
    return unavailable();
  } finally {
    clearTimeout(timer);
  }
}
