import {
  coverImageUrl,
  eventPreviewRequest,
  eventShareMeta,
  formatEventDate,
  isUuid,
  parsePreviewRows,
  trimDescription,
} from '../eventShare.ts';

const SUPABASE = 'https://abc.supabase.co';

describe('isUuid', () => {
  it('accepts event ids, including the seed ones', () => {
    expect(isUuid('0992e92c-f5b1-49aa-9006-8d3965f5d91a')).toBe(true);
    expect(isUuid('00000000-0000-4000-8000-000000001214')).toBe(true);
  });
  it('rejects anything else', () => {
    expect(isUuid('new')).toBe(false);
    expect(isUuid('0992e92c-f5b1-49aa-9006-8d3965f5d91a.html')).toBe(false);
    expect(isUuid('0992e92c-f5b1-49aa-9006-8d3965f5d91a&select=*')).toBe(false);
  });
});

describe('eventPreviewRequest', () => {
  it('calls the event_share_preview RPC with the anon key and the id', () => {
    const { url, init } = eventPreviewRequest(`${SUPABASE}/`, 'anon-key', '00000000-0000-4000-8000-000000001214');
    expect(url).toBe(`${SUPABASE}/rest/v1/rpc/event_share_preview`);
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ apikey: 'anon-key', Authorization: 'Bearer anon-key' });
    expect(JSON.parse(init.body as string)).toEqual({ p_id: '00000000-0000-4000-8000-000000001214' });
  });
});

describe('parsePreviewRows', () => {
  const row = { title: 'Sopar', description: null, starts_at: '2026-12-20T19:00:00+00:00', cover_path: null };
  it('returns the first row', () => {
    expect(parsePreviewRows([row])).toEqual(row);
  });
  it('returns null for no rows or unexpected data', () => {
    expect(parsePreviewRows([])).toBeNull();
    expect(parsePreviewRows({ message: 'error' })).toBeNull();
    expect(parsePreviewRows([{ title: 1, starts_at: 'x' }])).toBeNull();
    expect(parsePreviewRows(null)).toBeNull();
  });
});

describe('formatEventDate', () => {
  it('formats in Catalan, Madrid time (winter)', () => {
    expect(formatEventDate('2024-12-14T18:00:00Z')).toBe('Dissabte 14 de desembre de 2024 · 19:00');
  });
  it('elides "de" before a vowel and handles summer time', () => {
    expect(formatEventDate('2026-04-18T07:30:00Z')).toBe('Dissabte 18 d’abril de 2026 · 09:30');
    expect(formatEventDate('2025-10-05T08:00:00Z')).toBe('Diumenge 5 d’octubre de 2025 · 10:00');
  });
  it('uses the Madrid calendar day around midnight and DST changes', () => {
    expect(formatEventDate('2025-12-31T23:30:00Z')).toBe('Dijous 1 de gener de 2026 · 00:30');
    // 2026-03-29: clocks go from 02:00 CET to 03:00 CEST.
    expect(formatEventDate('2026-03-29T01:00:00Z')).toBe('Diumenge 29 de març de 2026 · 03:00');
  });
});

describe('trimDescription', () => {
  it('flattens newlines and spaces', () => {
    expect(trimDescription('  Hola\n\nmón   bonic ')).toBe('Hola món bonic');
  });
  it('handles a missing description', () => {
    expect(trimDescription(null)).toBe('');
  });
  it('cuts long text on a word boundary', () => {
    const text = 'paraula '.repeat(60);
    const out = trimDescription(text, 50);
    expect(out.length).toBeLessThanOrEqual(50);
    expect(out).toMatch(/^(paraula )+paraula…$/);
  });
  it('drops trailing punctuation before the ellipsis', () => {
    expect(trimDescription('Una frase curta, i una altra de molt més llarga', 18)).toBe('Una frase curta…');
  });
});

describe('coverImageUrl', () => {
  it('keeps the logo when there is no cover', () => {
    expect(coverImageUrl(null, SUPABASE)).toBeNull();
    expect(coverImageUrl('  ', SUPABASE)).toBeNull();
  });
  it('makes site paths absolute', () => {
    expect(coverImageUrl('/seed/rocanbeer_2024.jpg', SUPABASE)).toBe('https://cam9b.pages.dev/seed/rocanbeer_2024.jpg');
  });
  it('keeps full URLs', () => {
    expect(coverImageUrl('https://x.test/a.jpg', SUPABASE)).toBe('https://x.test/a.jpg');
  });
  it('points storage paths at the public bucket', () => {
    expect(coverImageUrl('abc/foto 1.jpg', `${SUPABASE}/`)).toBe(
      `${SUPABASE}/storage/v1/object/public/event-covers/abc/foto%201.jpg`,
    );
  });
});

describe('eventShareMeta', () => {
  const event = {
    title: "Roca'n'Beer · Concerts",
    description: 'Concerts i\ncervesa.',
    starts_at: '2024-12-14T18:00:00Z',
    cover_path: '/seed/rocanbeer_2024.jpg',
  };
  it('builds title, date + description, canonical URL and cover', () => {
    expect(eventShareMeta(event, { supabaseUrl: SUPABASE, path: '/events/x' })).toEqual({
      title: "Roca'n'Beer · Concerts",
      description: 'Dissabte 14 de desembre de 2024 · 19:00 · Concerts i cervesa.',
      url: 'https://cam9b.pages.dev/events/x',
      image: 'https://cam9b.pages.dev/seed/rocanbeer_2024.jpg',
    });
  });
  it('uses only the date without a description, and no image without a cover', () => {
    const meta = eventShareMeta({ ...event, description: null, cover_path: null }, { supabaseUrl: SUPABASE, path: '/sortides/x' });
    expect(meta.description).toBe('Dissabte 14 de desembre de 2024 · 19:00');
    expect(meta.image).toBeNull();
  });
});
