import { allDayRange, buildCalendar, CLUB_CALENDAR, escapeText, foldLine, utcStamp, type CalendarEvent } from '../ical';

const base: CalendarEvent = {
  id: '4f8e',
  title: 'Pica d’Estats; ascensió, clàssica',
  description: 'Línia 1\nLínia 2',
  starts_at: '2026-12-12T07:00:00Z',
  ends_at: '2026-12-12T15:30:00Z',
  location: '',
  destination: 'Vall Ferrera',
  meeting_point: 'Plaça Major',
  updated_at: '2026-12-10T09:30:00Z',
};

const opts = { siteUrl: 'https://cam9b.pages.dev', now: Date.UTC(2026, 11, 1, 10, 0, 0), name: 'CAM 9B' };

describe('escapeText', () => {
  it('escapes backslashes, semicolons, commas and newlines (RFC 5545 TEXT)', () => {
    expect(escapeText('a\\b; c, d\ne\r\nf')).toBe('a\\\\b\\; c\\, d\\ne\\nf');
  });
});

describe('foldLine', () => {
  it('keeps short lines', () => {
    expect(foldLine('SUMMARY:x')).toBe('SUMMARY:x');
  });

  it('folds at 75 octets without splitting multi-byte characters', () => {
    const line = `DESCRIPTION:${'à'.repeat(100)}`;
    const folded = foldLine(line);
    for (const l of folded.split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
    expect(folded.split('\r\n').slice(1).every((l) => l.startsWith(' '))).toBe(true);
    expect(folded.replace(/\r\n /g, '')).toBe(line);
  });
});

it('formats UTC stamps', () => {
  expect(utcStamp(Date.UTC(2026, 6, 4, 6, 5, 9))).toBe('20260704T060509Z');
});

describe('allDayRange', () => {
  it('is null for a timed event', () => {
    expect(allDayRange('2026-12-12T07:00:00Z', null)).toBeNull();
  });

  it('is the Madrid day, end exclusive, for an event starting at Madrid midnight with no end', () => {
    // 00:00 in Madrid (winter, UTC+1) is 23:00 UTC the day before.
    expect(allDayRange('2026-12-11T23:00:00Z', null)).toEqual({ start: '20261212', end: '20261213' });
  });

  it('spans every day up to a Madrid-midnight end (summer, UTC+2)', () => {
    expect(allDayRange('2026-07-09T22:00:00Z', '2026-07-11T22:00:00Z')).toEqual({ start: '20260710', end: '20260712' });
  });

  it('is null when the end has a time', () => {
    expect(allDayRange('2026-12-11T23:00:00Z', '2026-12-12T15:00:00Z')).toBeNull();
  });
});

describe('buildCalendar', () => {
  const ics = buildCalendar([base, { ...base, id: 'b2', title: 'Assemblea', description: '', destination: '', meeting_point: '', location: 'Masia' }], opts);
  const lines = ics.split('\r\n');

  it('is one VCALENDAR with a VEVENT per event and CRLF line endings', () => {
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines).toContain('VERSION:2.0');
    expect(lines.filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(2);
    expect(lines.filter((l) => l === 'END:VEVENT')).toHaveLength(2);
    expect(lines[lines.length - 2]).toBe('END:VCALENDAR');
    expect(ics.endsWith('\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
  });

  it('names the calendar, its time zone and how often to refresh', () => {
    expect(lines).toContain('X-WR-CALNAME:CAM 9B');
    expect(lines).toContain('NAME:CAM 9B'); // RFC 7986, for clients that read the standard name
    expect(lines).toContain('X-WR-TIMEZONE:Europe/Madrid');
    expect(lines).toContain('REFRESH-INTERVAL;VALUE=DURATION:PT6H');
    expect(lines).toContain('X-PUBLISHED-TTL:PT6H');
    expect(lines).toContain('METHOD:PUBLISH');
  });

  it("names the club feed in Catalan", () => {
    expect(CLUB_CALENDAR).toEqual({
      name: 'CAM 9B · Activitats',
      description: "Sortides i activitats del Centre d'Activitats de Muntanya 9 Barris",
    });
  });

  it('has no X-WR-CALDESC unless a description is given', () => {
    expect(ics).not.toContain('X-WR-CALDESC');
  });

  it('describes the calendar when asked (escaped and folded like any TEXT)', () => {
    const desc = "Sortides i activitats del Centre d'Activitats de Muntanya 9 Barris";
    const withDesc = buildCalendar([base], { ...opts, name: 'CAM 9B · Activitats', description: desc });
    const unfolded = withDesc.replace(/\r\n /g, '').split('\r\n');
    expect(unfolded).toContain('X-WR-CALNAME:CAM 9B · Activitats');
    expect(unfolded).toContain(`X-WR-CALDESC:${desc}`);
    expect(withDesc.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });

  it('uses UTC times, the same UID as the single-event .ics and LAST-MODIFIED', () => {
    expect(lines).toContain('UID:4f8e@cam9b');
    expect(lines).toContain('DTSTART:20261212T070000Z');
    expect(lines).toContain('DTEND:20261212T153000Z');
    expect(lines).toContain('DTSTAMP:20261201T100000Z');
    expect(lines).toContain('LAST-MODIFIED:20261210T093000Z');
  });

  it('escapes text and puts the place in LOCATION', () => {
    expect(ics).toContain('SUMMARY:Pica d’Estats\\; ascensió\\, clàssica');
    expect(ics).toContain('LOCATION:Vall Ferrera · Plaça Major');
    expect(ics).toContain('LOCATION:Masia');
  });

  it('links each event page in URL and at the end of DESCRIPTION', () => {
    const unfolded = ics.replace(/\r\n /g, '');
    expect(unfolded).toContain('URL:https://cam9b.pages.dev/events/4f8e');
    expect(unfolded).toContain('DESCRIPTION:Línia 1\\nLínia 2\\n\\nhttps://cam9b.pages.dev/events/4f8e');
    expect(unfolded).toContain('DESCRIPTION:https://cam9b.pages.dev/events/b2');
  });

  it('writes all-day events as DATE values', () => {
    const allDay = buildCalendar([{ ...base, starts_at: '2026-12-11T23:00:00Z', ends_at: null }], opts).split('\r\n');
    expect(allDay).toContain('DTSTART;VALUE=DATE:20261212');
    expect(allDay).toContain('DTEND;VALUE=DATE:20261213');
  });

  it('lasts two hours when there is no end', () => {
    expect(buildCalendar([{ ...base, ends_at: null }], opts)).toContain('DTEND:20261212T090000Z');
  });

  it('folds every line to 75 octets', () => {
    const long = buildCalendar([{ ...base, description: 'x'.repeat(400) }], opts);
    for (const l of long.split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  });

  it('is a valid empty calendar with no events', () => {
    const empty = buildCalendar([], opts);
    expect(empty).toContain('BEGIN:VCALENDAR');
    expect(empty).not.toContain('BEGIN:VEVENT');
  });
});

describe('buildCalendar output is limited to the safe columns', () => {
  it('emits only title, dates, place, page URL and description per event (the members feed relies on it)', () => {
    const lines = buildCalendar([base], opts).split('\r\n');
    const vevent = lines.slice(lines.indexOf('BEGIN:VEVENT') + 1, lines.indexOf('END:VEVENT'));
    const keys = vevent.filter((l) => !l.startsWith(' ')).map((l) => l.split(/[:;]/)[0]);
    expect(keys.sort()).toEqual(['DESCRIPTION', 'DTEND', 'DTSTAMP', 'DTSTART', 'LAST-MODIFIED', 'LOCATION', 'SUMMARY', 'UID', 'URL']);
  });
});
