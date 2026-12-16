import { getReport, listReports, saveReport } from '../api';
import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';

jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: jest.fn(),
    rpc: jest.fn(),
    storage: {
      from: (bucket: string) => ({
        getPublicUrl: (path: string) => ({ data: { publicUrl: `https://x/storage/v1/object/public/${bucket}/${path}` } }),
      }),
    },
  },
}));

const from = supabase.from as jest.Mock;

beforeEach(() => jest.clearAllMocks());

it('lists outings with a report newest first, using the first photo or the event cover', async () => {
  const limit = jest.fn().mockResolvedValue({
    data: [
      { id: 'e1', title: 'A', starts_at: '2026-12-12T07:00:00Z', cover_path: 'u/c.jpg', type: 'official_outing', discipline: 'hiking', outing_reports: { photos: ['/seed/a.jpg', '/seed/b.jpg'] } },
      { id: 'e2', title: 'B', starts_at: '2026-11-07T07:00:00Z', cover_path: 'u/c.jpg', type: 'private_outing', discipline: null, outing_reports: [{ photos: [] }] },
    ],
    error: null,
  });
  const order = jest.fn().mockReturnValue({ limit });
  const inType = jest.fn().mockReturnValue({ order });
  const select = jest.fn().mockReturnValue({ in: inType });
  from.mockReturnValue({ select });
  const reports = await listReports({ limit: 3 });
  expect(from).toHaveBeenCalledWith('events');
  expect(select.mock.calls[0][0]).toContain('outing_reports!inner(photos');
  expect(order).toHaveBeenCalledWith('starts_at', { ascending: false });
  expect(limit).toHaveBeenCalledWith(3);
  expect(reports.map((r) => r.cover)).toEqual([`${env.siteUrl}/seed/a.jpg`, 'https://x/storage/v1/object/public/event-covers/u/c.jpg']);
  expect(reports[0]).toMatchObject({ discipline: 'hiking', photoCount: 2 });
});

it('keeps events (Rocobloc…) out of the outings archive: only outing types are asked for', async () => {
  const order = jest.fn().mockResolvedValue({ data: [], error: null });
  const inType = jest.fn().mockReturnValue({ order });
  from.mockReturnValue({ select: jest.fn().mockReturnValue({ in: inType }) });
  await listReports();
  expect(inType).toHaveBeenCalledWith('type', ['official_outing', 'private_outing']);
});

it('lists the reports of club events (never meetings) for the events archive', async () => {
  const order = jest.fn().mockResolvedValue({
    data: [{ id: 'r1', title: '8è Rocobloc', starts_at: '2026-06-13T14:00:00Z', cover_path: '/seed/rocobloc_2026.jpg', type: 'event', discipline: null, outing_reports: { photos: [] } }],
    error: null,
  });
  const inType = jest.fn().mockReturnValue({ order });
  from.mockReturnValue({ select: jest.fn().mockReturnValue({ in: inType }) });
  const reports = await listReports({ kind: 'events' });
  expect(inType).toHaveBeenCalledWith('type', ['event']);
  expect(reports[0]).toMatchObject({ eventId: 'r1', type: 'event', cover: `${env.siteUrl}/seed/rocobloc_2026.jpg` });
});

it('saves through the save_report function (which turns blank links into null)', async () => {
  const rpc = supabase.rpc as jest.Mock;
  rpc.mockResolvedValue({ error: null });
  await saveReport('e1', { title: 'T', body: ' Hola ', trackUrls: [' ', 'https://ca.wikiloc.com/a-1', 'https://ca.wikiloc.com/b-2'], albumUrl: 'https://a', photos: ['u/p.jpg'], attendeeIds: ['u1'], guests: '' });
  expect(rpc).toHaveBeenCalledWith('save_report', {
    p_event: 'e1',
    p_body: 'Hola',
    // The crònica keeps the first link, for older app versions.
    p_wikiloc_url: 'https://ca.wikiloc.com/a-1',
    p_album_url: 'https://a',
    p_photos: ['u/p.jpg'],
    p_attendee_ids: ['u1'],
    p_guests: '',
    p_place: null,
    p_place_lat: null,
    p_place_lng: null,
  });
});

it('saves the crònica place only as an override; null keeps inheriting the outing place', async () => {
  const rpc = supabase.rpc as jest.Mock;
  rpc.mockResolvedValue({ error: null });
  const base = { title: 'T', body: '', trackUrls: [], albumUrl: null, photos: [], attendeeIds: [], guests: '' };
  await saveReport('e1', { ...base, place: { text: ' Montseny ', lat: 41.77, lng: 2.4 } });
  expect(rpc.mock.calls[0][1]).toMatchObject({ p_place: 'Montseny', p_place_lat: 41.77, p_place_lng: 2.4 });
  await saveReport('e1', { ...base, place: null });
  expect(rpc.mock.calls[1][1]).toMatchObject({ p_place: null, p_place_lat: null, p_place_lng: null });
});

it('reads the report without the private columns and adds them from report_private', async () => {
  const maybeSingle = jest.fn().mockResolvedValue({
    data: { event_id: 'e1', body: 'Bé', photos: [], event: { id: 'e1' } },
    error: null,
  });
  const eq = jest.fn().mockReturnValue({ maybeSingle });
  const select = jest.fn().mockReturnValue({ eq });
  from.mockReturnValue({ select });
  (supabase.rpc as jest.Mock).mockResolvedValue({ data: [{ attendee_ids: ['u1'], guests: 'Joan' }], error: null });
  const report = await getReport('e1');
  expect(select.mock.calls[0][0]).not.toContain('*,');
  expect(select.mock.calls[0][0]).not.toMatch(/guests|attendee_ids/);
  // The crònica's own place (null = the outing's).
  expect(select.mock.calls[0][0]).toContain('place, place_lat, place_lng');
  expect(supabase.rpc).toHaveBeenCalledWith('report_private', { p_event: 'e1' });
  expect(report).toMatchObject({ body: 'Bé', attendee_ids: ['u1'], guests: 'Joan' });
});

it('gives non-members an empty attendee list and no guests', async () => {
  const maybeSingle = jest.fn().mockResolvedValue({ data: { event_id: 'e1', body: 'Bé', photos: [], event: { id: 'e1' } }, error: null });
  from.mockReturnValue({ select: () => ({ eq: () => ({ maybeSingle }) }) });
  (supabase.rpc as jest.Mock).mockResolvedValue({ data: [], error: null });
  expect(await getReport('e1')).toMatchObject({ attendee_ids: [], guests: '' });
});

it('gives each card the cover point only when it was set on the photo the card shows', async () => {
  const limit = jest.fn().mockResolvedValue({
    data: [
      { id: 'e1', title: 'A', starts_at: '2026-12-12T07:00:00Z', cover_path: 'u/c.jpg', cover_focus: { path: '/seed/a.jpg', x: 30, y: 15 }, type: 'official_outing', discipline: null, outing_reports: { photos: ['/seed/a.jpg'] } },
      { id: 'e2', title: 'B', starts_at: '2026-11-07T07:00:00Z', cover_path: 'u/c.jpg', cover_focus: { path: 'u/c.jpg', x: 60, y: 40 }, type: 'official_outing', discipline: null, outing_reports: { photos: [] } },
      { id: 'e3', title: 'C', starts_at: '2026-10-07T07:00:00Z', cover_path: 'u/c.jpg', cover_focus: { path: 'u/old.jpg', x: 60, y: 40 }, type: 'official_outing', discipline: null, outing_reports: { photos: ['/seed/new.jpg'] } },
    ],
    error: null,
  });
  from.mockReturnValue({ select: jest.fn().mockReturnValue({ in: jest.fn().mockReturnValue({ order: jest.fn().mockReturnValue({ limit }) }) }) });
  const reports = await listReports({ limit: 3 });
  expect(reports.map((r) => r.coverFocus)).toEqual([{ x: 30, y: 15 }, { x: 60, y: 40 }, null]);
});
