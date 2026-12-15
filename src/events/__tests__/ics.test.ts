import { buildIcs, icsFileName } from '../ics';

const base = {
  id: '4f8e',
  title: 'Pica d’Estats; ascensió, clàssica',
  description: 'Línia 1\nLínia 2',
  starts_at: '2026-12-12T07:00:00Z',
  ends_at: '2026-12-12T15:30:00Z',
  location: '',
  destination: 'Vall Ferrera',
  meeting_point: 'Plaça Major',
};

describe('buildIcs', () => {
  const ics = buildIcs(base, { url: 'https://cam9b.pages.dev/events/4f8e', now: Date.UTC(2026, 11, 1, 10, 0, 0) });
  const lines = ics.split('\r\n');

  it('is a VCALENDAR with one VEVENT, CRLF line endings', () => {
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines).toContain('BEGIN:VEVENT');
    expect(lines).toContain('END:VEVENT');
    expect(lines[lines.length - 2]).toBe('END:VCALENDAR');
    expect(ics.endsWith('\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toContain('\n');
  });

  it('uses UTC times and a stable UID', () => {
    expect(lines).toContain('DTSTART:20261212T070000Z');
    expect(lines).toContain('DTEND:20261212T153000Z');
    expect(lines).toContain('DTSTAMP:20261201T100000Z');
    expect(lines).toContain('UID:4f8e@cam9b');
  });

  it('escapes commas, semicolons and newlines', () => {
    expect(ics).toContain('SUMMARY:Pica d’Estats\\; ascensió\\, clàssica');
    expect(ics).toContain('Línia 1\\nLínia 2');
  });

  it('puts the destination and meeting point in LOCATION and the page in URL', () => {
    expect(ics).toContain('LOCATION:Vall Ferrera · Plaça Major');
    expect(ics.replace(/\r\n /g, '')).toContain('URL:https://cam9b.pages.dev/events/4f8e');
  });

  it('folds lines longer than 75 octets', () => {
    const long = buildIcs({ ...base, description: 'x'.repeat(300) }, { url: 'u', now: 0 });
    for (const l of long.split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
    expect(long.replace(/\r\n /g, '')).toContain('x'.repeat(300));
  });

  it('lasts two hours when there is no end', () => {
    const noEnd = buildIcs({ ...base, ends_at: null }, { url: 'u', now: 0 });
    expect(noEnd).toContain('DTEND:20261212T090000Z');
  });
});

it('names the file after the title', () => {
  expect(icsFileName('Pica d’Estats 2026!')).toBe('pica-d-estats-2026.ics');
});
