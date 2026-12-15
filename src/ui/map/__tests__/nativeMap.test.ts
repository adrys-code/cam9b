import { deltaForZoom, fitRegion, fromNative, nativeMapsSupported, regionAround, toNative } from '../nativeMap';

describe('nativeMapsSupported', () => {
  it('Android needs the Maps SDK key baked into the build (else the SDK crashes on mount)', () => {
    expect(nativeMapsSupported('android', { nativeMaps: true })).toBe(true);
    expect(nativeMapsSupported('android', { nativeMaps: false })).toBe(false);
    expect(nativeMapsSupported('android', {})).toBe(false);
    expect(nativeMapsSupported('android', undefined)).toBe(false);
  });

  it('iOS uses Apple Maps (no key); other platforms have no native map', () => {
    expect(nativeMapsSupported('ios', undefined)).toBe(true);
    expect(nativeMapsSupported('web', { nativeMaps: true })).toBe(false);
  });
});

describe('coordinates', () => {
  it('maps {lat,lng} to and from react-native-maps, rounding picked points to 6 decimals', () => {
    expect(toNative({ lat: 41.4, lng: 2.1 })).toEqual({ latitude: 41.4, longitude: 2.1 });
    expect(fromNative({ latitude: 41.12345678, longitude: 2.98765432 })).toEqual({ lat: 41.123457, lng: 2.987654 });
  });
});

describe('regions', () => {
  it('a closer zoom shows a smaller span (halves per level)', () => {
    expect(deltaForZoom(14)).toBeCloseTo(deltaForZoom(13) / 2);
    expect(regionAround({ lat: 41, lng: 2 }, 14)).toEqual({ latitude: 41, longitude: 2, latitudeDelta: deltaForZoom(14), longitudeDelta: deltaForZoom(14) });
  });

  it('nothing to fit: null; one point: centred at maxZoom (default 14)', () => {
    expect(fitRegion([])).toBeNull();
    expect(fitRegion([{ lat: 41, lng: 2 }])).toEqual(regionAround({ lat: 41, lng: 2 }, 14));
    expect(fitRegion([{ lat: 41, lng: 2 }], { maxZoom: 10 })).toEqual(regionAround({ lat: 41, lng: 2 }, 10));
  });

  it('several points: centred on their box, with margin, never closer than maxZoom (default 15)', () => {
    const r = fitRegion([
      { lat: 42, lng: 1 },
      { lat: 43, lng: 3 },
    ])!;
    expect(r.latitude).toBeCloseTo(42.5);
    expect(r.longitude).toBeCloseTo(2);
    expect(r.latitudeDelta).toBeGreaterThan(1);
    expect(r.longitudeDelta).toBeGreaterThan(2);
    // Two points a few metres apart: clamped to the closest zoom allowed.
    const near = fitRegion([
      { lat: 42, lng: 1 },
      { lat: 42.00001, lng: 1.00001 },
    ])!;
    expect(near.latitudeDelta).toBeCloseTo(deltaForZoom(15));
    expect(fitRegion([{ lat: 42, lng: 1 }, { lat: 42.00001, lng: 1 }], { maxZoom: 10 })!.longitudeDelta).toBeCloseTo(deltaForZoom(10));
  });

  it('tappable markers get a wider margin', () => {
    const pts = [
      { lat: 42, lng: 1 },
      { lat: 43, lng: 3 },
    ];
    expect(fitRegion(pts, { wide: true })!.latitudeDelta).toBeGreaterThan(fitRegion(pts)!.latitudeDelta);
  });
});
