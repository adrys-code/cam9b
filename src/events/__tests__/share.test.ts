import { buildShareMessage, eventUrl, whatsappShareUrl } from '../share';

const event = {
  id: 'e1',
  title: 'Pica d’Estats',
  starts_at: '2026-12-12T07:00:00Z',
  ends_at: null,
  destination: 'Pica d’Estats (3.143 m)',
  meeting_point: 'Plaça Virrei Amat',
  type: 'official_outing' as const,
};
const site = 'https://cam9b.pages.dev';

describe('share', () => {
  it('builds the event url', () => {
    expect(eventUrl(site, 'e1')).toBe('https://cam9b.pages.dev/events/e1');
  });
  it('includes the title, the destination and the link', () => {
    const text = buildShareMessage(event, 'ca', site);
    expect(text).toContain('Pica d’Estats');
    expect(text).toContain('Pica d’Estats (3.143 m)');
    expect(text).toContain('Plaça Virrei Amat');
    expect(text).toContain('08:00');
    expect(text).toContain('https://cam9b.pages.dev/events/e1');
  });
  it('leaves out empty fields', () => {
    const text = buildShareMessage({ ...event, destination: '', meeting_point: '' }, 'es', site);
    expect(text).not.toMatch(/:\s*$/m);
  });
  it('encodes the WhatsApp text', () => {
    expect(whatsappShareUrl('a b&c')).toBe('https://wa.me/?text=a%20b%26c');
  });
});
