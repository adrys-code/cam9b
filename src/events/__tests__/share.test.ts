import { env } from '@/lib/env';

import { buildReportShareMessage, buildShareMessage, eventUrl, whatsappShareUrl } from '../share';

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

describe('buildReportShareMessage', () => {
  // The host comes from env, like the app: CI runs with different site/Supabase settings.
  const base = env.siteUrl.replace(/\/+$/, '');
  const report = {
    body: 'Vam sortir de matí amb boira.\n\nDesprés, sol a la carena.',
    event: { id: 'e1', type: 'official_outing' as const, title: '  Pedraforca ', starts_at: '2026-11-07T07:00:00Z' },
  };

  it('is the bold title, the date, a line of the crònica, a blank line and the link (ca)', () => {
    expect(buildReportShareMessage(report, 'ca', env.siteUrl).split('\n')).toEqual([
      '*Pedraforca*',
      '7 novembre 2026',
      'Vam sortir de matí amb boira.',
      '',
      `Llegeix la crònica: ${base}/sortides/e1`,
    ]);
  });

  it('says it in Spanish and links an event crònica under /esdeveniments', () => {
    const text = buildReportShareMessage({ ...report, event: { ...report.event, type: 'event' } }, 'es', `${env.siteUrl}/`);
    expect(text).toContain('7 noviembre 2026');
    expect(text.endsWith(`Lee la crónica: ${base}/esdeveniments/e1`)).toBe(true);
  });

  it('trims a long first line to about 140 characters with an ellipsis', () => {
    const long = `${'paraula '.repeat(40)}final`;
    const line = buildReportShareMessage({ ...report, body: `\n  ${long}` }, 'ca', env.siteUrl).split('\n')[2];
    expect(line.length).toBeLessThanOrEqual(141);
    expect(line.endsWith('…')).toBe(true);
    expect(line.startsWith('paraula paraula')).toBe(true);
  });

  it('leaves out the crònica line when the body is empty', () => {
    expect(buildReportShareMessage({ ...report, body: '  ' }, 'ca', env.siteUrl).split('\n')).toEqual([
      '*Pedraforca*',
      '7 novembre 2026',
      '',
      `Llegeix la crònica: ${base}/sortides/e1`,
    ]);
  });
});
