import { buildCalendar, CLUB_CALENDAR, MEMBERS_CALENDAR, type CalendarEvent } from '../ical';
import { feedCalendar, isCalendarToken, parseFeedResult } from '../memberCalendar';

const event: CalendarEvent = {
  id: 'e1',
  title: 'Assemblea',
  description: 'Ordre del dia',
  starts_at: '2026-12-12T18:00:00Z',
  ends_at: null,
  location: 'Local',
  destination: '',
  meeting_point: '',
  updated_at: null,
};
const TOKEN = 'a'.repeat(64);

describe('isCalendarToken', () => {
  it('accepts the 64 hex characters my_calendar_token() makes (256 random bits)', () => {
    expect(isCalendarToken(TOKEN)).toBe(true);
    expect(isCalendarToken('0123456789abcdef'.repeat(4))).toBe(true);
  });

  it.each([null, undefined, '', 'abc', 'A'.repeat(64), 'g'.repeat(64), `${TOKEN}0`, `${TOKEN.slice(1)}'`, ' '.repeat(64)])(
    'rejects %p without asking the database',
    (k) => {
      expect(isCalendarToken(k)).toBe(false);
    },
  );
});

describe('feedCalendar', () => {
  it('names the members feed «CAM 9B · Socis», with its own description', () => {
    expect(feedCalendar(true)).toBe(MEMBERS_CALENDAR);
    expect(MEMBERS_CALENDAR.name).toBe('CAM 9B · Socis');
    expect(MEMBERS_CALENDAR.description).toBeTruthy();
  });

  it('falls back to the public club calendar for everyone else', () => {
    expect(feedCalendar(false)).toBe(CLUB_CALENDAR);
    expect(CLUB_CALENDAR.name).toBe('CAM 9B · Activitats');
  });
});

describe('parseFeedResult', () => {
  it('reads the members flag and the events of calendar_feed()', () => {
    expect(parseFeedResult({ members: true, events: [event] })).toEqual({ members: true, events: [event] });
  });

  it.each([null, undefined, 'x', {}, { members: 'yes', events: 'no' }])('reads %p as a public feed with no events', (raw) => {
    expect(parseFeedResult(raw)).toEqual({ members: false, events: [] });
  });

  it('never treats a truthy non-boolean as a member', () => {
    expect(parseFeedResult({ members: 1, events: [event] })).toEqual({ members: false, events: [event] });
  });
});

describe('buildCalendar with the members name', () => {
  const lines = buildCalendar([event], { siteUrl: 'https://club.example', now: 0, ...MEMBERS_CALENDAR }).split('\r\n');

  it('carries the members name and description', () => {
    expect(lines).toContain('X-WR-CALNAME:CAM 9B · Socis');
    expect(lines).toContain('NAME:CAM 9B · Socis');
    expect(lines.some((l) => l.startsWith('X-WR-CALDESC:'))).toBe(true);
  });

  it("still links each event's page on the site", () => {
    expect(lines).toContain('URL:https://club.example/events/e1');
  });
});
