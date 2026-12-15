import { env } from '@/lib/env';

import { madridToUtc } from '../dates';
import { clubFeedLinks, googleCalendarUrl, memberFeedLinks, subscribeLinks } from '../googleCalendar';

const base = {
  id: '4f8e',
  title: 'Pica d’Estats & més',
  description: 'Línia 1\nLínia 2',
  starts_at: '2026-12-12T07:00:00Z',
  ends_at: '2026-12-12T15:30:00Z',
  location: '',
  destination: 'Vall Ferrera',
  meeting_point: 'Plaça Major',
};
const pageUrl = 'https://cam9b.pages.dev/events/4f8e';

function params(url: string): URLSearchParams {
  return new URL(url).searchParams;
}

describe('googleCalendarUrl', () => {
  it('opens Google Calendar’s add-event template', () => {
    const url = googleCalendarUrl(base, pageUrl);
    expect(url.startsWith('https://calendar.google.com/calendar/render?action=TEMPLATE&')).toBe(true);
  });

  it('percent-encodes every value (spaces as %20, never +)', () => {
    const url = googleCalendarUrl(base, pageUrl);
    expect(url).toContain('text=Pica%20d%E2%80%99Estats%20%26%20m%C3%A9s');
    expect(url).not.toContain('+');
    expect(params(url).get('text')).toBe('Pica d’Estats & més');
  });

  it('gives timed events as UTC start/end', () => {
    expect(params(googleCalendarUrl(base, pageUrl)).get('dates')).toBe('20261212T070000Z/20261212T153000Z');
  });

  it('converts Madrid wall-clock times to UTC across DST (winter +1 h, summer +2 h)', () => {
    const winter = { ...base, starts_at: madridToUtc('2027-01-16', '08:00'), ends_at: madridToUtc('2027-01-16', '14:00') };
    const summer = { ...base, starts_at: madridToUtc('2027-07-10', '08:00'), ends_at: null };
    expect(params(googleCalendarUrl(winter, pageUrl)).get('dates')).toBe('20270116T070000Z/20270116T130000Z');
    // No end: two hours, like the .ics.
    expect(params(googleCalendarUrl(summer, pageUrl)).get('dates')).toBe('20270710T060000Z/20270710T080000Z');
  });

  it('gives all-day events as dates, end exclusive', () => {
    const allDay = { ...base, starts_at: madridToUtc('2027-02-20', '00:00'), ends_at: madridToUtc('2027-02-22', '00:00') };
    expect(params(googleCalendarUrl(allDay, pageUrl)).get('dates')).toBe('20270220/20270222');
  });

  it('puts the description and the event page in details, and the place in location', () => {
    const p = params(googleCalendarUrl(base, pageUrl));
    expect(p.get('details')).toBe(`Línia 1\nLínia 2\n\n${pageUrl}`);
    expect(p.get('location')).toBe('Vall Ferrera · Plaça Major');
  });

  it('leaves out an empty location and keeps the page link without a description', () => {
    const p = params(googleCalendarUrl({ ...base, description: ' ', destination: '', meeting_point: '' }, pageUrl));
    expect(p.has('location')).toBe(false);
    expect(p.get('details')).toBe(pageUrl);
  });

  it('shortens a very long description but keeps the page link', () => {
    const details = params(googleCalendarUrl({ ...base, description: 'x'.repeat(5000) }, pageUrl)).get('details')!;
    expect(details.length).toBeLessThan(1200);
    expect(details.endsWith(`…\n\n${pageUrl}`)).toBe(true);
  });
});

describe('clubFeedLinks', () => {
  const links = clubFeedLinks('https://club.example/');

  it("points at the site's own /calendari.ics (a Pages Function proxying calendar-feed)", () => {
    // ?v=2: Google keeps one copy per feed URL; the plain one is stuck with its URL as the name.
    expect(links.https).toBe('https://club.example/calendari.ics?v=2');
  });

  it('offers the webcal:// form for Apple Calendar and others', () => {
    expect(links.webcal).toBe('webcal://club.example/calendari.ics?v=2');
  });

  it('adds it to Google Calendar by URL (cid = the encoded webcal URL: Google rejects an https one as invalid)', () => {
    expect(links.google).toBe('https://calendar.google.com/calendar/r?cid=webcal%3A%2F%2Fclub.example%2Fcalendari.ics%3Fv%3D2');
  });

  it('keeps http for a local site', () => {
    expect(clubFeedLinks('http://localhost:8788').webcal).toBe('webcal://localhost:8788/calendari.ics?v=2');
  });

  it('builds from the configured site URL, never the Supabase one', () => {
    const fromEnv = clubFeedLinks(env.siteUrl);
    expect(fromEnv.https).toBe(`${env.siteUrl.replace(/\/+$/, '')}/calendari.ics?v=2`);
    expect(fromEnv.https).not.toContain('/functions/v1/');
  });
});

describe('memberFeedLinks', () => {
  const TOKEN = '0123456789abcdef'.repeat(4);
  const links = memberFeedLinks('https://club.example/', TOKEN);

  it("points at the member's personal /calendari-socis.ics?k=<token>", () => {
    expect(links.https).toBe(`https://club.example/calendari-socis.ics?k=${TOKEN}`);
    expect(links.webcal).toBe(`webcal://club.example/calendari-socis.ics?k=${TOKEN}`);
  });

  it("keeps Google's r?cid=<encoded webcal URL> form", () => {
    expect(links.google).toBe(`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(links.webcal)}`);
  });
});

describe('subscribeLinks', () => {
  const TOKEN = 'f'.repeat(64);
  const site = env.siteUrl;

  it.each(['member', 'admin'] as const)('gives a %s with a token their personal feed', (role) => {
    expect(subscribeLinks(site, role, TOKEN)).toEqual({ personal: true, links: memberFeedLinks(site, TOKEN) });
  });

  it.each([
    ['anon', TOKEN],
    ['user', TOKEN],
    ['member', undefined],
    ['member', null],
    ['admin', ''],
    ['member', 'not-a-token'],
  ] as const)('gives the public feed to %s with token %p', (role, token) => {
    expect(subscribeLinks(site, role, token)).toEqual({ personal: false, links: clubFeedLinks(site) });
  });
});
