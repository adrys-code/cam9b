import { getReport, listReports, saveReport } from '../api';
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

it('lists events with a report newest first, using the first photo or the event cover', async () => {
  const limit = jest.fn().mockResolvedValue({
    data: [
      { id: 'e1', title: 'A', starts_at: '2026-12-12T07:00:00Z', cover_path: 'u/c.jpg', type: 'official_outing', outing_reports: { photos: ['/seed/a.jpg'] } },
      { id: 'e2', title: 'B', starts_at: '2026-11-07T07:00:00Z', cover_path: 'u/c.jpg', type: 'event', outing_reports: [{ photos: [] }] },
    ],
    error: null,
  });
  const order = jest.fn().mockReturnValue({ limit });
  const select = jest.fn().mockReturnValue({ order });
  from.mockReturnValue({ select });
  const reports = await listReports(3);
  expect(from).toHaveBeenCalledWith('events');
  expect(select.mock.calls[0][0]).toContain('outing_reports!inner(photos)');
  expect(order).toHaveBeenCalledWith('starts_at', { ascending: false });
  expect(limit).toHaveBeenCalledWith(3);
  expect(reports.map((r) => r.cover)).toEqual(['/seed/a.jpg', 'https://x/storage/v1/object/public/event-covers/u/c.jpg']);
  expect(reports[1].type).toBe('event');
});

it('saves through the save_report function (which turns blank links into null)', async () => {
  const rpc = supabase.rpc as jest.Mock;
  rpc.mockResolvedValue({ error: null });
  await saveReport('e1', { title: 'T', body: ' Hola ', wikilocUrl: ' ', albumUrl: 'https://a', photos: ['u/p.jpg'], attendeeIds: ['u1'], guests: '' });
  expect(rpc).toHaveBeenCalledWith('save_report', {
    p_event: 'e1',
    p_body: 'Hola',
    p_wikiloc_url: '',
    p_album_url: 'https://a',
    p_photos: ['u/p.jpg'],
    p_attendee_ids: ['u1'],
    p_guests: '',
  });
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
  expect(supabase.rpc).toHaveBeenCalledWith('report_private', { p_event: 'e1' });
  expect(report).toMatchObject({ body: 'Bé', attendee_ids: ['u1'], guests: 'Joan' });
});

it('gives non-members an empty attendee list and no guests', async () => {
  const maybeSingle = jest.fn().mockResolvedValue({ data: { event_id: 'e1', body: 'Bé', photos: [], event: { id: 'e1' } }, error: null });
  from.mockReturnValue({ select: () => ({ eq: () => ({ maybeSingle }) }) });
  (supabase.rpc as jest.Mock).mockResolvedValue({ data: [], error: null });
  expect(await getReport('e1')).toMatchObject({ attendee_ids: [], guests: '' });
});
