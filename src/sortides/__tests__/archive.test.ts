import { buildArchive, groupByYear } from '../archive';

jest.mock('@/lib/supabase', () => ({
  supabase: { storage: { from: () => ({ getPublicUrl: (p: string) => ({ data: { publicUrl: `https://x/${p}` } }) }) } },
}));

const summary = (eventId: string, startsAt: string) => ({ eventId, title: eventId, startsAt, cover: null, coverFocus: null, type: 'official_outing' as const, discipline: null, photoCount: 2, excerpt: '' });
const outing = (id: string, starts_at: string, cover_path: string | null = null) => ({ id, title: id, starts_at, type: 'official_outing' as const, discipline: null, cover_path, cover_focus: null });

it('merges the crònicas with the outings that have none, newest first, each linking where it should', () => {
  const items = buildArchive([summary('a', '2026-12-12T07:00:00Z')], [outing('a', '2026-12-12T07:00:00Z'), outing('b', '2025-10-04T07:00:00Z', 'u/b.jpg')]);
  expect(items.map((i) => [i.eventId, i.href, i.hasReport])).toEqual([
    ['a', '/sortides/a', true],
    ['b', '/events/b', false],
  ]);
  expect(items[1].cover).toBe('https://x/u/b.jpg');
});

it('groups by the year in Madrid, so a New Year’s Eve night outing counts for the new year', () => {
  const groups = groupByYear([{ startsAt: '2025-12-31T23:30:00Z' }, { startsAt: '2025-12-31T21:00:00Z' }, { startsAt: '2024-06-01T07:00:00Z' }]);
  expect(groups.map((g) => [g.year, g.items.length])).toEqual([
    ['2026', 1],
    ['2025', 1],
    ['2024', 1],
  ]);
});
