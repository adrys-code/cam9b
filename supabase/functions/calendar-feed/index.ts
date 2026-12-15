// The club's subscribable calendar (iCalendar feed), linked from /calendari through the site's own
// /calendari.ics (a Pages Function proxying this one; this URL stays for older subscribers): Google Calendar ("add by
// URL"), Apple Calendar (webcal://) and others poll it, so new events show up on their own.
// Deployed with --no-verify-jwt: calendar apps send no Authorization header. It only ever shows what
// anon can already read on the site: it queries with the ANON key (RLS applies: public events only),
// filters is_public explicitly as well, and selects only public columns (no organizer, minutes,
// WhatsApp link or participants).
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { buildCalendar, CLUB_CALENDAR, type CalendarEvent } from '../_shared/ical.ts';
import { FEED_MAX_EVENTS, FEED_PAST_DAYS } from '../_shared/memberCalendar.ts';

const SITE_URL = (Deno.env.get('SITE_URL') ?? 'http://localhost:8081').replace(/\/$/, '');
// The window is shared with the members' feed (calendar-feed-members).
const PAST_DAYS = FEED_PAST_DAYS;
const MAX_EVENTS = FEED_MAX_EVENTS;
const COLUMNS = 'id, title, description, starts_at, ends_at, location, destination, meeting_point, updated_at';

const HEADERS = {
  'Content-Type': 'text/calendar; charset=utf-8',
  'Content-Disposition': 'inline; filename="cam9b.ics"',
  // Calendar apps poll every few hours; a short cache absorbs bursts.
  'Cache-Control': 'public, max-age=900',
  'Access-Control-Allow-Origin': '*',
};

Deno.serve(async (req) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  try {
    const anon = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const now = Date.now();
    const { data, error } = await anon
      .from('events')
      .select(COLUMNS)
      .eq('is_public', true)
      .gte('starts_at', new Date(now - PAST_DAYS * 86_400_000).toISOString())
      .order('starts_at', { ascending: true })
      .limit(MAX_EVENTS);
    if (error) {
      console.error('[calendar-feed]', error);
      return new Response('internal error', { status: 500 });
    }
    const body = buildCalendar((data ?? []) as CalendarEvent[], { siteUrl: SITE_URL, now, ...CLUB_CALENDAR });
    return new Response(req.method === 'HEAD' ? null : body, { headers: HEADERS });
  } catch (e) {
    console.error('[calendar-feed]', e);
    return new Response('internal error', { status: 500 });
  }
});
