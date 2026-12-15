import { buildPlaces, placeOf, placesView, type OutingPlaceRow } from '@/sortides/places';

const NOW = new Date('2026-12-15T12:00:00Z');

const row = (over: Partial<OutingPlaceRow> & { id: string }): OutingPlaceRow => ({
  title: `Sortida ${over.id}`,
  starts_at: '2026-05-10T07:00:00Z',
  type: 'official_outing',
  destination: 'Pedraforca',
  destination_lat: 42.2393,
  destination_lng: 1.7036,
  location: '',
  location_lat: null,
  location_lng: null,
  ...over,
});

describe('placeOf', () => {
  it('uses the destination pin and text', () => {
    expect(placeOf(row({ id: 'a' }))).toEqual({ name: 'Pedraforca', lat: 42.2393, lng: 1.7036 });
  });

  it('falls back to the legacy location pin, then to the title for the name', () => {
    const r = row({ id: 'a', destination: '', destination_lat: null, destination_lng: null, location: 'Montserrat', location_lat: 41.59, location_lng: 1.83 });
    expect(placeOf(r)).toEqual({ name: 'Montserrat', lat: 41.59, lng: 1.83 });
    expect(placeOf({ ...r, location: ' ' })?.name).toBe('Sortida a');
  });

  it('is null without any pin (the meeting point is not a place we have been)', () => {
    expect(placeOf(row({ id: 'a', destination_lat: null, destination_lng: null }))).toBeNull();
  });
});

describe('buildPlaces', () => {
  it('is empty without rows or pins', () => {
    expect(buildPlaces([], [], NOW)).toEqual([]);
    expect(buildPlaces([row({ id: 'a', destination_lat: null, destination_lng: null })], [], NOW)).toEqual([]);
  });

  it('merges outings at the same spot (within ~250 m) into one place', () => {
    const places = buildPlaces(
      [
        row({ id: 'a', starts_at: '2024-03-01T07:00:00Z', destination: 'Pedraforca (Gósol)' }),
        row({ id: 'b', starts_at: '2025-03-01T07:00:00Z', destination_lat: 42.2405, destination_lng: 1.7041 }),
        row({ id: 'c', destination: 'Puigmal', destination_lat: 42.3833, destination_lng: 2.1167 }),
      ],
      [],
      NOW,
    );
    expect(places).toHaveLength(2);
    const pedra = places.find((p) => p.visits.length === 2)!;
    expect(pedra.visits.map((v) => v.eventId)).toEqual(['b', 'a']);
    // Named after the newest outing there.
    expect(pedra.name).toBe('Pedraforca');
    expect(places.find((p) => p.name === 'Puigmal')!.visits).toHaveLength(1);
  });

  it('splits past from upcoming against `now`, and links each to the right page', () => {
    const places = buildPlaces(
      [
        row({ id: 'done', starts_at: '2026-05-10T07:00:00Z', destination: 'Montseny', destination_lat: 41.77, destination_lng: 2.4 }),
        row({ id: 'noreport', starts_at: '2026-06-10T07:00:00Z', destination: 'Cadí', destination_lat: 42.28, destination_lng: 1.68 }),
        row({ id: 'next', starts_at: '2027-01-20T07:00:00Z', destination: 'Puigmal', destination_lat: 42.3833, destination_lng: 2.1167 }),
      ],
      ['done'],
      NOW,
    );
    const by = (name: string) => places.find((p) => p.name === name)!;
    expect(by('Montseny')).toMatchObject({ tone: 'past', visits: [{ eventId: 'done', upcoming: false, href: '/sortides/done' }] });
    // Past without a crònica: the outing page, as in the archive.
    expect(by('Cadí')).toMatchObject({ tone: 'past', visits: [{ eventId: 'noreport', upcoming: false, href: '/events/noreport' }] });
    expect(by('Puigmal')).toMatchObject({ tone: 'upcoming', visits: [{ eventId: 'next', upcoming: true, href: '/events/next' }] });
  });

  it('a place with past and upcoming outings is a past pin; upcoming visits come first (soonest), then past (newest)', () => {
    const [p] = buildPlaces(
      [
        row({ id: 'old', starts_at: '2023-01-01T07:00:00Z' }),
        row({ id: 'later', starts_at: '2027-06-01T07:00:00Z' }),
        row({ id: 'recent', starts_at: '2026-01-01T07:00:00Z' }),
        row({ id: 'soon', starts_at: '2027-01-01T07:00:00Z', destination: 'Pedraforca nord' }),
      ],
      [],
      NOW,
    );
    expect(p.tone).toBe('past');
    expect(p.visits.map((v) => v.eventId)).toEqual(['soon', 'later', 'recent', 'old']);
    // The name comes from the newest outing we already did.
    expect(p.name).toBe('Pedraforca');
  });

  it('a place with only upcoming outings takes the soonest one’s name', () => {
    const [p] = buildPlaces(
      [row({ id: 'x', starts_at: '2027-06-01T07:00:00Z', destination: 'Far' }), row({ id: 'y', starts_at: '2027-01-01T07:00:00Z', destination: 'Soon' })],
      [],
      NOW,
    );
    expect(p).toMatchObject({ tone: 'upcoming', name: 'Soon' });
  });

  it('gives every place a stable id', () => {
    const rows = [row({ id: 'a' }), row({ id: 'b', destination_lat: 41, destination_lng: 2 })];
    const ids = buildPlaces(rows, [], NOW).map((p) => p.id);
    expect(new Set(ids).size).toBe(2);
    expect(buildPlaces(rows, [], NOW).map((p) => p.id)).toEqual(ids);
  });
});

describe('placesView', () => {
  const place = (lat: number, lng: number) => buildPlaces([row({ id: `${lat}`, destination_lat: lat, destination_lng: lng })], [], NOW)[0];

  it('is null with no places (the section hides)', () => {
    expect(placesView([])).toBeNull();
  });

  it('centres a lone place at a regional zoom', () => {
    expect(placesView([place(42.2393, 1.7036)])).toEqual({ kind: 'single', center: { lat: 42.2393, lng: 1.7036 }, zoom: 10 });
  });

  it('fits the bounds of several places', () => {
    expect(placesView([place(42.2393, 1.7036), place(41.59, 1.83), place(42.5, 2.4)])).toEqual({
      kind: 'fit',
      southWest: { lat: 41.59, lng: 1.7036 },
      northEast: { lat: 42.5, lng: 2.4 },
      maxZoom: 10,
    });
  });
});
