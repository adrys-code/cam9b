import { buildMapOptions, hasGoogleKey, mapLanguage, pickProvider, toLatLng } from '../googleMap';

describe('hasGoogleKey / pickProvider', () => {
  it('uses Google only with a non-blank key that has not failed', () => {
    expect(hasGoogleKey('AIzaFake')).toBe(true);
    expect(hasGoogleKey('')).toBe(false);
    expect(hasGoogleKey('   ')).toBe(false);
    expect(hasGoogleKey(undefined)).toBe(false);
    expect(pickProvider('AIzaFake', false)).toBe('google');
    expect(pickProvider('AIzaFake', true)).toBe('leaflet');
    expect(pickProvider('', false)).toBe('leaflet');
  });
});

describe('mapLanguage', () => {
  it('follows the UI language, Catalan by default', () => {
    expect(mapLanguage('es')).toBe('es');
    expect(mapLanguage('es-ES')).toBe('es');
    expect(mapLanguage('ca')).toBe('ca');
    expect(mapLanguage('en')).toBe('ca');
  });
});

describe('toLatLng', () => {
  it('maps a Google click position to a rounded {lat,lng}', () => {
    expect(toLatLng({ lat: () => 41.43761234567, lng: () => 2.169349999 })).toEqual({ lat: 41.437612, lng: 2.16935 });
    expect(toLatLng(null)).toBeNull();
    expect(toLatLng(undefined)).toBeNull();
  });
});

describe('buildMapOptions', () => {
  it('builds a calm map that lets the page scroll past it', () => {
    const o = buildMapOptions({ center: { lat: 41.441, lng: 2.17 }, zoom: 13, interactive: false });
    expect(o).toMatchObject({
      center: { lat: 41.441, lng: 2.17 },
      zoom: 13,
      gestureHandling: 'cooperative',
      clickableIcons: false,
      streetViewControl: false,
      mapTypeControl: false,
      fullscreenControl: false,
      zoomControl: true,
    });
    expect(o.draggableCursor).toBeUndefined();
  });

  it('uses a crosshair and one-finger panning when the map picks a point', () => {
    expect(buildMapOptions({ center: { lat: 1, lng: 2 }, zoom: 16, interactive: true })).toMatchObject({ draggableCursor: 'crosshair', gestureHandling: 'greedy' });
  });
});
