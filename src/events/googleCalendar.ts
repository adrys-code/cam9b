// Google Calendar without keys or OAuth: the public "add event" template link for one event, and
// "add by URL" for the club's subscribable feed (/calendari.ics on the site, a Pages Function that
// proxies the calendar-feed Edge Function).
import { allDayRange, placeOf, timedRange, utcStamp, type CalendarEvent } from '../../supabase/functions/_shared/ical';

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

/**
 * The club feed on the club's own site: its https URL (to copy), webcal:// (Apple Calendar,
 * Outlook...) and Google's add-by-URL link (with the webcal URL). So subscribe dialogs read webcal://cam9b.pages.dev/…
 */
export function clubFeedLinks(siteUrl: string): { https: string; webcal: string; google: string } {
  const https = `${siteUrl.replace(/\/+$/, '')}${CLUB_FEED_PATH}`;
  const webcal = https.replace(/^https?:\/\//, 'webcal://');
  // Google rejects an https feed in cid as an invalid URL: it takes webcal:// (which it fetches over
  // http and, after the redirect to https, names after its URL instead of X-WR-CALNAME).
  return { https, webcal, google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}` };
}
