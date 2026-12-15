// The members' personal calendar feed, behind the site's /calendari-socis.ics?k=<token> (a Pages
// Function that passes the token in the x-calendar-token header). Deployed with --no-verify-jwt:
// calendar apps send no Authorization header; the secret is the token.
// Every request looks the token up again (calendar_feed(), service_role only): a profile that is
// still member/admin gets every event in the public feed's window («CAM 9B · Socis»); a former
// member, a deleted profile, an unknown or malformed token gets the public events («CAM 9B ·
// Activitats»), with the same 200 and headers, so nothing tells whether a token exists.
// Only the columns an iCalendar event needs: no minutes, organizer, participants or WhatsApp links.
// The token is never logged.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { buildCalendar } from '../_shared/ical.ts';
import { CALENDAR_TOKEN_HEADER, FEED_MAX_EVENTS, FEED_PAST_DAYS, feedCalendar, isCalendarToken, parseFeedResult } from '../_shared/memberCalendar.ts';

const SITE_URL = (Deno.env.get('SITE_URL') ?? 'http://localhost:8081').replace(/\/$/, '');

const HEADERS = {
  'Content-Type': 'text/calendar; charset=utf-8',
  'Content-Disposition': 'inline; filename="cam9b.ics"',
  // Personal: never in a shared cache.
  'Cache-Control': 'private, max-age=900',
  'X-Robots-Tag': 'noindex',
};

Deno.serve(async (req) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  try {
    const raw = req.headers.get(CALENDAR_TOKEN_HEADER);
    const token = isCalendarToken(raw) ? raw : null;
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const now = Date.now();
    const { data, error } = await admin.rpc('calendar_feed', {
      p_token: token,
      p_since: new Date(now - FEED_PAST_DAYS * 86_400_000).toISOString(),
      p_limit: FEED_MAX_EVENTS,
    });
    if (error) {
      console.error('[calendar-feed-members]', error.message);
      return new Response('internal error', { status: 500, headers: { 'Cache-Control': 'no-store' } });
    }
    const { members, events } = parseFeedResult(data);
    const body = buildCalendar(events, { siteUrl: SITE_URL, now, ...feedCalendar(members) });
    return new Response(req.method === 'HEAD' ? null : body, { headers: HEADERS });
  } catch (e) {
    console.error('[calendar-feed-members]', e instanceof Error ? e.message : 'error');
    return new Response('internal error', { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
});
