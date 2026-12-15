// Google Calendar without keys or OAuth: the public "add event" template link for one event, and
// "add by URL" for the club's subscribable feed (/calendari.ics on the site, a Pages Function that
// proxies the calendar-feed Edge Function) or a member's personal one (/calendari-socis.ics?k=…).
import { allDayRange, placeOf, timedRange, utcStamp, type CalendarEvent } from '../../supabase/functions/_shared/ical';
import { isCalendarToken } from '../../supabase/functions/_shared/memberCalendar';

type GoogleEvent = Omit<CalendarEvent, 'updated_at'>;

/** Long descriptions are cut so the link stays well under URL limits. */
const MAX_DESCRIPTION = 1000;

function datesParam(e: GoogleEvent): string {
  const allDay = allDayRange(e.starts_at, e.ends_at);
  if (allDay) return `${allDay.start}/${allDay.end}`;
  const { start, end } = timedRange(e);
  return `${utcStamp(start)}/${utcStamp(end)}`;
}

function details(description: string, pageUrl: string): string {
  const text = description.trim();
  const cut = text.length > MAX_DESCRIPTION ? `${text.slice(0, MAX_DESCRIPTION).trimEnd()}…` : text;
  return [cut, pageUrl].filter(Boolean).join('\n\n');
}

/**
 * https://calendar.google.com/calendar/render?action=TEMPLATE&text=…&dates=…&details=…&location=…
 * Timed events in UTC (20261212T070000Z/…), all-day ones as dates with an exclusive end. Values are
 * percent-encoded with encodeURIComponent (spaces as %20, never "+").
 */
export function googleCalendarUrl(e: GoogleEvent, pageUrl: string): string {
  const where = placeOf(e);
  const params: [string, string][] = [
    ['action', 'TEMPLATE'],
    ['text', e.title.trim()],
    ['dates', datesParam(e)],
    ['details', details(e.description, pageUrl)],
    ...(where ? ([['location', where]] as [string, string][]) : []),
  ];
  return `https://calendar.google.com/calendar/render?${params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
}

/**
 * The feed's path on the site (functions/calendari.ics.ts). Google keeps one shared copy per feed URL
 * and the plain /calendari.ics got stuck named after its URL: ?v=2 is a URL it had never seen (the
 * function ignores the query). Bump it only if Google gets stuck again.
 */
export const CLUB_FEED_PATH = '/calendari.ics?v=2';

type FeedLinks = { https: string; webcal: string; google: string };

// A feed's https URL (to copy), webcal:// (Apple Calendar, Outlook...) and Google's add-by-URL link.
function feedLinks(https: string): FeedLinks {
  const webcal = https.replace(/^https?:\/\//, 'webcal://');
  // Google rejects an https feed in cid as an invalid URL: it takes webcal:// (which it fetches over
  // http and, after the redirect to https, names after its URL instead of X-WR-CALNAME).
  return { https, webcal, google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}` };
}

const site = (siteUrl: string) => siteUrl.replace(/\/+$/, '');

/**
 * The club feed on the club's own site, so subscribe dialogs read webcal://cam9b.pages.dev/…
 */
export function clubFeedLinks(siteUrl: string): FeedLinks {
  return feedLinks(`${site(siteUrl)}${CLUB_FEED_PATH}`);
}

/** A member's personal feed (functions/calendari-socis.ics.ts): every event, private ones too. */
export function memberFeedLinks(siteUrl: string, token: string): FeedLinks {
  return feedLinks(`${site(siteUrl)}/calendari-socis.ics?k=${encodeURIComponent(token)}`);
}

/**
 * Which feed the subscribe band offers: a member's or admin's personal one once their token has
 * loaded, the public one otherwise (and meanwhile: never a link without a token).
 */
export function subscribeLinks(siteUrl: string, role: string, token: string | null | undefined): { personal: boolean; links: FeedLinks } {
  if ((role === 'member' || role === 'admin') && isCalendarToken(token)) return { personal: true, links: memberFeedLinks(siteUrl, token) };
  return { personal: false, links: clubFeedLinks(siteUrl) };
}
