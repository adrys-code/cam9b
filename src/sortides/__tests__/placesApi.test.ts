import { supabase } from '@/lib/supabase';
import { listOutingPlaces } from '@/sortides/placesApi';

jest.mock('@/lib/supabase', () => ({ supabase: { from: jest.fn() } }));

const from = supabase.from as jest.Mock;

it('reads past and upcoming outings that have a pin, with anon-readable columns only', async () => {
  const rows = [{ id: 'e1' }];
  const limit = jest.fn().mockResolvedValue({ data: rows, error: null });
  const order = jest.fn().mockReturnValue({ limit });
  const or = jest.fn().mockReturnValue({ order });
  const inType = jest.fn().mockReturnValue({ or });
  const select = jest.fn().mockReturnValue({ in: inType });
  from.mockReturnValue({ select });
  await expect(listOutingPlaces()).resolves.toEqual(rows);
  expect(from).toHaveBeenCalledWith('events');
  expect(select.mock.calls[0][0]).toBe('id, title, starts_at, type, destination, destination_lat, destination_lng, location, location_lat, location_lng');
  expect(inType).toHaveBeenCalledWith('type', ['official_outing', 'private_outing']);
  expect(or).toHaveBeenCalledWith('destination_lat.not.is.null,location_lat.not.is.null');
  // No date filter: upcoming outings are on the map too.
  expect(order).toHaveBeenCalledWith('starts_at', { ascending: true });
});

it('throws on error (the section then stays hidden)', async () => {
  const limit = jest.fn().mockResolvedValue({ data: null, error: { message: 'boom' } });
  from.mockReturnValue({ select: () => ({ in: () => ({ or: () => ({ order: () => ({ limit }) }) }) }) });
  await expect(listOutingPlaces()).rejects.toThrow('boom');
});
