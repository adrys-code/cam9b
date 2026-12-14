import { listReports, saveReport } from '../api';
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

it('upserts only the writable columns, with blank links as null', async () => {
  const upsert = jest.fn().mockResolvedValue({ error: null });
  from.mockReturnValue({ upsert });
  await saveReport('e1', { body: ' Hola ', wikilocUrl: ' ', albumUrl: 'https://a', photos: ['u/p.jpg'], attendeeIds: ['u1'], guests: '' });
  expect(from).toHaveBeenCalledWith('outing_reports');
  expect(upsert).toHaveBeenCalledWith({
    event_id: 'e1',
    body: 'Hola',
    wikiloc_url: null,
    album_url: 'https://a',
    photos: ['u/p.jpg'],
    attendee_ids: ['u1'],
    guests: '',
  });
});
