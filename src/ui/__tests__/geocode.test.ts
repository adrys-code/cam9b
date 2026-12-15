import { searchPlaces, __resetGeocodeClock } from '../map/geocode';

const fetchMock = jest.fn();
beforeEach(() => {
  __resetGeocodeClock();
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({
    ok: true,
    json: async () => [{ lat: '41.4410', lon: '2.1700', display_name: 'Masia de la Guineueta, Nou Barris, Barcelona' }],
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

describe('searchPlaces (Nominatim)', () => {
  it('asks Nominatim in Spain, in the UI language, with no personal data', async () => {
    const r = await searchPlaces('Masia Guineueta', 'ca');
    expect(r).toEqual([{ lat: 41.441, lng: 2.17, label: 'Masia de la Guineueta, Nou Barris, Barcelona' }]);
    const [url, init] = fetchMock.mock.calls[0];
    const u = new URL(url);
    expect(u.origin + u.pathname).toBe('https://nominatim.openstreetmap.org/search');
    expect(Object.fromEntries(u.searchParams)).toEqual({
      format: 'jsonv2',
      q: 'Masia Guineueta',
      countrycodes: 'es,ad,fr,pt,it,ch', // Andorra and the Pyrenees' French side too
      'accept-language': 'ca',
      limit: '5',
    });
    // Only the app's name (Nominatim's policy; jest runs as native, browsers send their own).
    expect(init?.headers).toEqual({ 'User-Agent': 'cam9b-app (+https://cam9b.pages.dev)' });
    expect(init?.credentials).toBe('omit');
  });
  it('does not call the service for a blank query', async () => {
    expect(await searchPlaces('   ', 'es')).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('waits so that requests are at least 1 s apart', async () => {
    let now = 10_000;
    const sleep = jest.fn(async (ms: number) => {
      now += ms;
    });
    await searchPlaces('a', 'ca', { now: () => now, sleep });
    now += 300;
    await searchPlaces('b', 'ca', { now: () => now, sleep });
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(sleep.mock.calls[0][0]).toBe(700);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it('throws on a failed response', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, json: async () => ({}) });
    await expect(searchPlaces('x', 'ca')).rejects.toThrow();
  });
});
