// The members' calendar feed (/calendari-socis.ics?k=<token>, calendar-feed-members Edge Function):
// token format, which calendar a lookup gives, and the window both feeds share. Pure, so the Edge
// Function, the Pages Function proxy and Jest all use it.
import { CLUB_CALENDAR, MEMBERS_CALENDAR, type CalendarEvent } from './ical.ts';

/** Past events kept in both feeds, so subscribers keep the recent history. */
export const FEED_PAST_DAYS = 365;
export const FEED_MAX_EVENTS = 500;

/** Header the Pages Function uses to pass the token on (kept out of the Edge Function's URL and logs). */
export const CALENDAR_TOKEN_HEADER = 'x-calendar-token';

/** my_calendar_token(): 32 random bytes as lowercase hex. Anything else never reaches the database. */
export function isCalendarToken(k: unknown): k is string {
  return typeof k === 'string' && /^[0-9a-f]{64}$/.test(k);
}

/** «CAM 9B · Socis» for a member's token, the public club calendar for everyone else. */
export function feedCalendar(members: boolean): { name: string; description: string } {
  return members ? MEMBERS_CALENDAR : CLUB_CALENDAR;
}

/** calendar_feed()'s jsonb, read defensively: anything unexpected is a public feed. */
export function parseFeedResult(raw: unknown): { members: boolean; events: CalendarEvent[] } {
  if (!raw || typeof raw !== 'object') return { members: false, events: [] };
  const { members, events } = raw as { members?: unknown; events?: unknown };
  return { members: members === true, events: Array.isArray(events) ? (events as CalendarEvent[]) : [] };
}
