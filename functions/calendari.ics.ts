// The club's subscribable calendar at https://<site>/calendari.ics (and webcal://<site>/calendari.ics),
// so "Subscribe" dialogs show the club's site instead of the Supabase project URL. Proxies the
// calendar-feed Edge Function (scripts/calendarFeed.ts); a 502 if it fails, never an empty calendar.
// Same config as functions/events/[id].ts: Cloudflare env SUPABASE_URL / SUPABASE_ANON_KEY when set,
// otherwise the build's public values (scripts/functionsConfig, written by write-functions-config.mjs).
import { serveCalendarFeed } from '../scripts/calendarFeed.ts';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../scripts/functionsConfig';

type Env = { SUPABASE_URL?: string; SUPABASE_ANON_KEY?: string };

export const onRequest: PagesFunction<Env> = ({ request, env }) =>
  serveCalendarFeed({
    method: request.method,
    supabaseUrl: env.SUPABASE_URL || SUPABASE_URL,
    anonKey: env.SUPABASE_ANON_KEY || SUPABASE_ANON_KEY,
    fetch: (input, init) => fetch(input, init),
  });
