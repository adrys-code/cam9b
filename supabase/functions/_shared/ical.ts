// iCalendar (RFC 5545) building blocks, shared by the single-event .ics download in the app
// (src/events/ics.ts) and the club's subscribable feed (calendar-feed Edge Function).
// Pure module (no Deno/Node APIs, only Intl and TextEncoder) so it runs in the Edge Function, the
// app and Jest.

/** The columns anon can read that an iCalendar event needs. */
export type CalendarEvent = {
  id: string;
  title: string;
  description: string;
  starts_at: string;
  ends_at: string | null;
  location: string;
  destination: string;
  meeting_point: string;
  updated_at?: string | null;
};

const TIME_ZONE = 'Europe/Madrid';
/** An event without an end lasts two hours (calendars need a DTEND). */
export const DEFAULT_DURATION_MS = 2 * 3_600_000;

/** 20261212T070000Z */
export function utcStamp(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** RFC 5545 TEXT: backslash, semicolon, comma and newlines are escaped. */
export function escapeText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** RFC 5545: lines are at most 75 octets; continuation lines start with one space. */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = '';
  for (const ch of line) {
    const limit = out.length === 0 ? 75 : 74;
    if (enc.encode(cur + ch).length > limit) {
      out.push(cur);
      cur = ch;
    } else cur += ch;
  }
  out.push(cur);
  return out.join('\r\n ');
}

const madridParts = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

// Madrid wall clock of an instant: YYYYMMDD and minutes since midnight.
function madrid(iso: string): { day: string; minutes: number } {
  const parts = madridParts.formatToParts(new Date(iso));
  const v = (t: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === t)?.value ?? '';
  // Some ICU builds print midnight as 24 even with h23.
  return { day: `${v('year')}${v('month')}${v('day')}`, minutes: (Number(v('hour')) % 24) * 60 + Number(v('minute')) };
}

function nextDay(yyyymmdd: string): string {
  const d = new Date(Date.UTC(Number(yyyymmdd.slice(0, 4)), Number(yyyymmdd.slice(4, 6)) - 1, Number(yyyymmdd.slice(6, 8)) + 1));
  return d.toISOString().slice(0, 10).replace(/-/g, '');
}

/**
 * The Madrid days of an all-day event (end exclusive, as iCalendar and Google want), or null for a
 * timed one. Every event is timed today (the form requires a time); an event that starts at Madrid
 * midnight and has no end, or ends at a later Madrid midnight, is read as all-day.
 */
export function allDayRange(startsAt: string, endsAt: string | null): { start: string; end: string } | null {
  const s = madrid(startsAt);
  if (s.minutes !== 0) return null;
  if (!endsAt) return { start: s.day, end: nextDay(s.day) };
  const e = madrid(endsAt);
  if (e.minutes !== 0 || e.day <= s.day) return null;
  return { start: s.day, end: e.day };
}

/** "Vall Ferrera · Plaça Major": destination, location and meeting point, the ones that are set. */
export function placeOf(e: Pick<CalendarEvent, 'destination' | 'location' | 'meeting_point'>): string {
  return [e.destination, e.location, e.meeting_point].map((s) => s.trim()).filter(Boolean).join(' · ');
}

/** The UTC start and end instants (ms) of a timed event. */
export function timedRange(e: Pick<CalendarEvent, 'starts_at' | 'ends_at'>): { start: number; end: number } {
  const start = new Date(e.starts_at).getTime();
  return { start, end: e.ends_at ? new Date(e.ends_at).getTime() : start + DEFAULT_DURATION_MS };
}

export const eventPageUrl = (siteUrl: string, id: string) => `${siteUrl.replace(/\/$/, '')}/events/${id}`;

type VeventOptions = { url: string; now: number; withUrlInDescription?: boolean };

/** The unfolded lines of one VEVENT. */
export function veventLines(e: CalendarEvent, { url, now, withUrlInDescription }: VeventOptions): string[] {
  const allDay = allDayRange(e.starts_at, e.ends_at);
  const range = timedRange(e);
  const where = placeOf(e);
  const text = e.description.trim();
  const description = withUrlInDescription ? [text, url].filter(Boolean).join('\n\n') : text;
  return [
    'BEGIN:VEVENT',
    `UID:${e.id}@cam9b`,
    `DTSTAMP:${utcStamp(now)}`,
    ...(e.updated_at ? [`LAST-MODIFIED:${utcStamp(new Date(e.updated_at).getTime())}`] : []),
    ...(allDay
      ? [`DTSTART;VALUE=DATE:${allDay.start}`, `DTEND;VALUE=DATE:${allDay.end}`]
      : [`DTSTART:${utcStamp(range.start)}`, `DTEND:${utcStamp(range.end)}`]),
    `SUMMARY:${escapeText(e.title.trim())}`,
    ...(description ? [`DESCRIPTION:${escapeText(description)}`] : []),
    ...(where ? [`LOCATION:${escapeText(where)}`] : []),
    `URL:${url}`,
    'END:VEVENT',
  ];
}

const HEADER = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CAM 9B//cam9b//CA', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];

/** Folds every line and joins with CRLF (with a final CRLF). */
export function serialize(lines: string[]): string {
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

/** A one-event calendar (the "Apple / Outlook" .ics download). */
export function singleEventCalendar(e: CalendarEvent, opts: { url: string; now: number }): string {
  return serialize([...HEADER, ...veventLines(e, opts), 'END:VCALENDAR']);
}

/** The club feed's name and description, as calendar apps show them. */
export const CLUB_CALENDAR = {
  name: 'CAM 9B · Activitats',
  description: "Sortides i activitats del Centre d'Activitats de Muntanya 9 Barris",
};

/** The members' personal feed (calendar-feed-members): every event, private outings and meetings too. */
export const MEMBERS_CALENDAR = {
  name: 'CAM 9B · Socis',
  description: "Totes les activitats del CAM 9B per als socis: sortides obertes i privades, activitats de socis i reunions. Enllaç personal, no el comparteixis.",
};

/**
 * The club's subscribable calendar: one VEVENT per event, each linking its page (in URL and at the
 * end of DESCRIPTION, since Google Calendar ignores URL). Clients refresh it about every 6 h.
 */
export function buildCalendar(
  events: CalendarEvent[],
  { siteUrl, now, name, description }: { siteUrl: string; now: number; name: string; description?: string },
): string {
  return serialize([
    ...HEADER,
    `NAME:${escapeText(name)}`,
    `X-WR-CALNAME:${escapeText(name)}`,
    ...(description ? [`X-WR-CALDESC:${escapeText(description)}`] : []),
    `X-WR-TIMEZONE:${TIME_ZONE}`,
    'REFRESH-INTERVAL;VALUE=DURATION:PT6H',
    'X-PUBLISHED-TTL:PT6H',
    ...events.flatMap((e) => veventLines(e, { url: eventPageUrl(siteUrl, e.id), now, withUrlInDescription: true })),
    'END:VCALENDAR',
  ]);
}
