// The members' personal calendar at https://<site>/calendari-socis.ics?k=<token> (and webcal://…):
// proxies the calendar-feed-members Edge Function with the token in a header. Every event for a
// current member's token, the public ones for anything else (always 200, same headers). Sent with
// Cache-Control: private and no Cache API use here, so Cloudflare never shares one member's feed.
// Same config as functions/calendari.ics.ts.
import { serveMemberCalendarFeed } from '../scripts/calendarFeed.ts';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../scripts/functionsConfig';

type Env = { SUPABASE_URL?: string; SUPABASE_ANON_KEY?: string };

export const onRequest: PagesFunction<Env> = ({ request, env }) =>
  serveMemberCalendarFeed({
    method: request.method,
    url: request.url,
    supabaseUrl: env.SUPABASE_URL || SUPABASE_URL,
    anonKey: env.SUPABASE_ANON_KEY || SUPABASE_ANON_KEY,
    fetch: (input, init) => fetch(input, init),
  });
