import { supabase } from '@/lib/supabase';
import { listOutingPlaces } from '@/sortides/placesApi';

jest.mock('@/lib/supabase', () => ({ supabase: { from: jest.fn() } }));

const from = supabase.from as jest.Mock;

it('reads past and upcoming outings that have a pin, with anon-readable columns only', async () => {
  const rows = [{ id: 'e1' }];
  const limit = jest.fn().mockResolvedValue({ data: rows, error: null });
  const order = jest.fn().mockReturnValue({ limit });
  const inType = jest.fn().mockReturnValue({ order });
  const select = jest.fn().mockReturnValue({ in: inType });
  from.mockReturnValue({ select });
  await expect(listOutingPlaces()).resolves.toEqual([{ id: 'e1', report: null }]);
  expect(from).toHaveBeenCalledWith('events');
  expect(select.mock.calls[0][0]).toBe(
    'id, title, starts_at, type, destination, destination_lat, destination_lng, location, location_lat, location_lng, outing_reports(place, place_lat, place_lng)',
  );
  expect(inType).toHaveBeenCalledWith('type', ['official_outing', 'private_outing']);
  // No pin filter on the event: a crònica pin alone also puts an outing on the map (buildPlaces skips the rest).
  // No date filter: upcoming outings are on the map too.
  expect(order).toHaveBeenCalledWith('starts_at', { ascending: true });
});

it('takes the crònica place from the embed, as an object or a one-element array', async () => {
  const place = { place: 'Montseny', place_lat: 41.77, place_lng: 2.4 };
  const limit = jest.fn().mockResolvedValue({ data: [{ id: 'a', outing_reports: place }, { id: 'b', outing_reports: [place] }, { id: 'c', outing_reports: [] }], error: null });
  from.mockReturnValue({ select: () => ({ in: () => ({ order: () => ({ limit }) }) }) });
  await expect(listOutingPlaces()).resolves.toEqual([
    { id: 'a', report: place },
    { id: 'b', report: place },
    { id: 'c', report: null },
  ]);
});

it('throws on error (the section then stays hidden)', async () => {
  const limit = jest.fn().mockResolvedValue({ data: null, error: { message: 'boom' } });
  from.mockReturnValue({ select: () => ({ in: () => ({ order: () => ({ limit }) }) }) });
  await expect(listOutingPlaces()).rejects.toThrow('boom');
});
