import { buildEventEmail, type EventEmailKind } from '../eventEmail';

const base = { eventTitle: 'Pica d’Estats', eventUrl: 'https://cam9b.pages.dev/events/abc', personName: 'Ada Lovelace' };
const kinds: EventEmailKind[] = ['signup', 'accepted', 'rejected', 'left'];

describe('buildEventEmail', () => {
  it('tells an accepted participant the event, its page and the WhatsApp group', () => {
    const m = buildEventEmail('accepted', 'ca', { ...base, whatsappUrl: 'https://chat.whatsapp.com/XYZ' });
    expect(m.subject).toContain('CAM 9B');
    expect(m.subject).toContain('Pica d’Estats');
    expect(m.text).toContain('Pica d’Estats');
    expect(m.text).toContain('https://cam9b.pages.dev/events/abc');
    expect(m.text).toContain('https://chat.whatsapp.com/XYZ');
  });

  it('leaves out the WhatsApp line when there is no link', () => {
    const m = buildEventEmail('accepted', 'ca', { ...base, whatsappUrl: null });
    expect(m.text).not.toMatch(/whatsapp/i);
    expect(m.text).toContain('https://cam9b.pages.dev/events/abc');
  });

  it('tells the organizer in Spanish who signed up', () => {
    const m = buildEventEmail('signup', 'es', base);
    expect(m.text).toContain('Ada Lovelace');
    expect(m.text).toContain('https://cam9b.pages.dev/events/abc');
  });

  it('uses a different subject for each kind', () => {
    for (const lang of ['ca', 'es'] as const) {
      const subjects = kinds.map((k) => buildEventEmail(k, lang, base).subject);
      expect(new Set(subjects).size).toBe(kinds.length);
    }
  });

  it('has every kind in both languages', () => {
    for (const lang of ['ca', 'es'] as const) {
      for (const k of kinds) {
        const m = buildEventEmail(k, lang, base);
        expect(m.subject).toContain('CAM 9B');
        expect(m.text).toContain('Pica d’Estats');
      }
    }
    expect(buildEventEmail('left', 'ca', base).text).not.toBe(buildEventEmail('left', 'es', base).text);
  });

  it('falls back to Catalan for an unknown language', () => {
    const m = buildEventEmail('accepted', 'en' as never, base);
    expect(m.text).toBe(buildEventEmail('accepted', 'ca', base).text);
  });
});
