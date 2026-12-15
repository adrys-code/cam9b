import { buildPlaces, effectivePlace, effectivePlaceValue, eventPlaceValue, placeOf, placesView, samePlace, type OutingPlaceRow } from '@/sortides/places';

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

describe('the crònica place', () => {
  const report = (lat: number | null, lng: number | null, place: string | null = 'Pedraforca, canal nord') => ({ place, place_lat: lat, place_lng: lng });

  it('the crònica override wins when it has a pin', () => {
    expect(effectivePlace(row({ id: 'a' }), report(42.25, 1.71))).toEqual({ name: 'Pedraforca, canal nord', lat: 42.25, lng: 1.71 });
    // A pinned override without text is named after the outing.
    expect(effectivePlace(row({ id: 'a' }), report(42.25, 1.71, null))?.name).toBe('Sortida a');
  });

  it('inherits the event place when the crònica has none (null) or no report at all', () => {
    const event = row({ id: 'a' });
    expect(effectivePlace(event, report(null, null, null))).toEqual(placeOf(event));
    expect(effectivePlace(event, null)).toEqual(placeOf(event));
    expect(effectivePlace(event)).toEqual(placeOf(event));
  });

  it('the event place as a field value: destination, else the legacy/club-event location, text kept without a pin', () => {
    expect(eventPlaceValue(row({ id: 'a', destination_lat: null, destination_lng: null }))).toEqual({ text: 'Pedraforca', lat: null, lng: null });
    expect(eventPlaceValue(row({ id: 'a', destination: '', destination_lat: null, destination_lng: null, location: 'Rocòdrom', location_lat: 41.4, location_lng: 2.1 }))).toEqual({
      text: 'Rocòdrom',
      lat: 41.4,
      lng: 2.1,
    });
    expect(eventPlaceValue(row({ id: 'a', destination: '', destination_lat: null, destination_lng: null }))).toEqual({ text: '', lat: null, lng: null });
  });

  it('the effective place as a field value: the pinned override, else the event place', () => {
    const event = row({ id: 'a', destination_lat: null, destination_lng: null });
    expect(effectivePlaceValue(event, report(42.25, 1.71))).toEqual({ text: 'Pedraforca, canal nord', lat: 42.25, lng: 1.71 });
    expect(effectivePlaceValue(event, report(null, null))).toEqual({ text: 'Pedraforca', lat: null, lng: null });
    expect(effectivePlaceValue(event, undefined)).toEqual({ text: 'Pedraforca', lat: null, lng: null });
  });

  it('compares places by trimmed text and pin', () => {
    expect(samePlace({ text: ' Pedraforca ', lat: 1, lng: 2 }, { text: 'Pedraforca', lat: 1, lng: 2 })).toBe(true);
    expect(samePlace({ text: 'Pedraforca', lat: 1, lng: 2 }, { text: 'Pedraforca', lat: 1, lng: 3 })).toBe(false);
    expect(samePlace({ text: 'Pedraforca', lat: null, lng: null }, { text: 'Cadí', lat: null, lng: null })).toBe(false);
  });

  it('the map: a past outing with a crònica uses the crònica place', () => {
    const [p] = buildPlaces([row({ id: 'done', starts_at: '2026-05-10T07:00:00Z', report: report(41.77, 2.4, 'Montseny') })], ['done'], NOW);
    expect(p).toMatchObject({ name: 'Montseny', lat: 41.77, lng: 2.4, visits: [{ eventId: 'done', href: '/sortides/done' }] });
  });

  it('the map: a crònica without its own place inherits the event pin', () => {
    const [p] = buildPlaces([row({ id: 'done', report: report(null, null, null) })], ['done'], NOW);
    expect(p).toMatchObject({ name: 'Pedraforca', lat: 42.2393, lng: 1.7036 });
  });

  it('the map: a crònica pin puts an outing without its own pin on the map', () => {
    const places = buildPlaces([row({ id: 'done', destination_lat: null, destination_lng: null, report: report(41.77, 2.4, 'Montseny') })], ['done'], NOW);
    expect(places).toHaveLength(1);
    expect(places[0].name).toBe('Montseny');
  });

  it('the map: an upcoming outing always uses the event place', () => {
    const [p] = buildPlaces([row({ id: 'next', starts_at: '2027-01-20T07:00:00Z', report: report(41.77, 2.4, 'Montseny') })], ['next'], NOW);
    expect(p).toMatchObject({ name: 'Pedraforca', lat: 42.2393, tone: 'upcoming' });
  });

  it('the map: a past outing not counted as having a crònica uses the event place', () => {
    const [p] = buildPlaces([row({ id: 'x', report: report(41.77, 2.4, 'Montseny') })], [], NOW);
    expect(p).toMatchObject({ name: 'Pedraforca', lat: 42.2393 });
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
