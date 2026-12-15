import { canHaveReport, eventHref, reportEditHref, reportHref, reportSection } from '@/sortides/routes';

describe('crònica URLs', () => {
  it('keeps outing crònicas under /sortides', () => {
    for (const type of ['official_outing', 'private_outing'] as const) {
      expect(reportSection(type)).toBe('sortides');
      expect(reportHref('e1', type)).toBe('/sortides/e1');
      expect(reportEditHref('e1', type)).toBe('/sortides/e1/edit');
    }
  });

  it('puts club event crònicas under /esdeveniments', () => {
    for (const type of ['event'] as const) {
      expect(reportSection(type)).toBe('esdeveniments');
      expect(reportHref('e1', type)).toBe('/esdeveniments/e1');
      expect(reportEditHref('e1', type)).toBe('/esdeveniments/e1/edit');
    }
  });
});

describe('canHaveReport', () => {
  it('is true for outings and club events, never for meetings (they have minutes)', () => {
    expect(canHaveReport('official_outing')).toBe(true);
    expect(canHaveReport('private_outing')).toBe(true);
    expect(canHaveReport('event')).toBe(true);
    expect(canHaveReport('meeting')).toBe(false);
  });
});

describe('eventHref: where a link to an event goes', () => {
  const now = Date.parse('2026-12-15T12:00:00Z');
  const past = '2026-06-13T14:00:00Z';
  const future = '2027-01-16T07:00:00Z';
  const withReports = new Set(['o1', 'r1', 'm1', 'up']);

  it('opens the crònica of a past outing or club event that has one', () => {
    expect(eventHref({ id: 'o1', type: 'official_outing', starts_at: past }, withReports, now)).toBe('/sortides/o1');
    expect(eventHref({ id: 'r1', type: 'event', starts_at: past }, withReports, now)).toBe('/esdeveniments/r1');
  });

  it('opens the event page of a past event without a crònica', () => {
    expect(eventHref({ id: 'x', type: 'event', starts_at: past }, withReports, now)).toBe('/events/x');
    expect(eventHref({ id: 'r1', type: 'event', starts_at: past }, undefined, now)).toBe('/events/r1');
  });

  it('always opens the event page of a meeting or an upcoming event', () => {
    expect(eventHref({ id: 'm1', type: 'meeting', starts_at: past }, withReports, now)).toBe('/events/m1');
    expect(eventHref({ id: 'up', type: 'official_outing', starts_at: future }, withReports, now)).toBe('/events/up');
  });
});
