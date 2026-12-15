import { act, render, screen, waitFor } from '@testing-library/react-native';

import { initI18n } from '@/i18n';

const mockEnv = { googleMapsKey: '' };
jest.mock('@/lib/env', () => ({
  get env() {
    return mockEnv;
  },
}));

jest.mock('../LeafletMapView.web', () => ({
  LeafletMapView: () => {
    const { Text: T } = jest.requireActual('react-native');
    return <T>leaflet-map</T>;
  },
}));

// Fake Google Maps JS API: records what the component builds; never touches the network.
type Handler = (e: unknown) => void;
const made = { maps: [] as FakeMap[], markers: [] as FakeMarker[], lines: [] as unknown[] };
class FakeMap {
  handlers: Record<string, Handler> = {};
  zoom: number;
  center: unknown;
  constructor(
    public el: unknown,
    public opts: { zoom: number; center: unknown },
  ) {
    this.zoom = opts.zoom;
    this.center = opts.center;
    made.maps.push(this);
  }
  addListener(name: string, h: Handler) {
    this.handlers[name] = h;
  }
  setCenter(c: unknown) {
    this.center = c;
  }
  setZoom(z: number) {
    this.zoom = z;
  }
  getZoom() {
    return this.zoom;
  }
  fitBounds = jest.fn();
}
class FakeMarker {
  handlers: Record<string, Handler> = {};
  constructor(public opts: { position: unknown; draggable: boolean }) {
    made.markers.push(this);
  }
  addListener(name: string, h: Handler) {
    this.handlers[name] = h;
  }
  setMap = jest.fn();
}
const libs = {
  core: {
    LatLngBounds: class {
      extend() {}
    },
    event: { addListenerOnce: jest.fn(), clearInstanceListeners: jest.fn() },
  },
  maps: {
    Map: FakeMap,
    Polyline: class {
      constructor(o: unknown) {
        made.lines.push(o);
      }
      setMap() {}
    },
  },
  marker: { Marker: FakeMarker },
};
const mockSetOptions = jest.fn();
const mockImportLibrary = jest.fn((name: keyof typeof libs) => Promise.resolve(libs[name]));
jest.mock('@googlemaps/js-api-loader', () => ({
  setOptions: (o: unknown) => mockSetOptions(o),
  importLibrary: (n: never) => mockImportLibrary(n),
}));

// eslint-disable-next-line import/first
import { MapView } from '../MapView.web';
// eslint-disable-next-line import/first
import { resetGoogleMapsForTests } from '../googleMap';

beforeAll(() => initI18n('es'));
beforeEach(() => {
  resetGoogleMapsForTests();
  made.maps = [];
  made.markers = [];
  made.lines = [];
  mockSetOptions.mockClear();
  mockImportLibrary.mockClear();
  mockEnv.googleMapsKey = '';
});

const latLng = (lat: number, lng: number) => ({ lat: () => lat, lng: () => lng });

describe('MapView (web)', () => {
  it('uses Leaflet when there is no Google key, without loading Google', async () => {
    await render(<MapView pin={{ lat: 41.4, lng: 2.1 }} />);
    expect(screen.getByText('leaflet-map')).toBeTruthy();
    expect(mockImportLibrary).not.toHaveBeenCalled();
  });

  it('loads Google with the key and the UI language, and a click sets the pin', async () => {
    mockEnv.googleMapsKey = 'AIzaTest';
    const onPress = jest.fn();
    await render(<MapView pin={{ lat: 41.4, lng: 2.1 }} onPress={onPress} accessibilityLabel="Mapa" />);
    await waitFor(() => expect(made.maps).toHaveLength(1));
    expect(screen.queryByText('leaflet-map')).toBeNull();
    expect(mockSetOptions).toHaveBeenCalledWith({ key: 'AIzaTest', v: 'weekly', language: 'es' });
    const m = made.maps[0];
    expect(m.opts).toMatchObject({ gestureHandling: 'greedy', draggableCursor: 'crosshair' });

    await waitFor(() => expect(made.markers).toHaveLength(1));
    expect(made.markers[0].opts).toMatchObject({ position: { lat: 41.4, lng: 2.1 }, draggable: true });
    expect(m.center).toEqual({ lat: 41.4, lng: 2.1 });

    await act(() => m.handlers.click({ latLng: latLng(41.123456789, 2.987654321) }));
    expect(onPress).toHaveBeenLastCalledWith({ lat: 41.123457, lng: 2.987654 });

    await act(() => made.markers[0].handlers.dragend({ latLng: latLng(41.5, 2.2) }));
    expect(onPress).toHaveBeenLastCalledWith({ lat: 41.5, lng: 2.2 });
  });

  it('draws a track line with a start pin and frames it', async () => {
    mockEnv.googleMapsKey = 'AIzaTest';
    const line = [
      { lat: 41.4, lng: 2.1 },
      { lat: 41.5, lng: 2.2 },
    ];
    await render(<MapView line={line} />);
    await waitFor(() => expect(made.lines).toHaveLength(1));
    expect(made.lines[0]).toMatchObject({ path: line });
    expect(made.markers).toHaveLength(1);
    expect(made.markers[0].opts.draggable).toBe(false);
    expect(made.maps[0].fitBounds).toHaveBeenCalled();
  });

  it('draws several track lines, each in its colour with a start pin, and frames them all', async () => {
    mockEnv.googleMapsKey = 'AIzaTest';
    const extended: unknown[] = [];
    const extend = jest.spyOn(libs.core.LatLngBounds.prototype, 'extend').mockImplementation(((p: unknown) => {
      extended.push(p);
    }) as never);
    const a = [
      { lat: 41.4, lng: 2.1 },
      { lat: 41.5, lng: 2.2 },
    ];
    const b = [
      { lat: 42.4, lng: 1.1 },
      { lat: 42.5, lng: 1.2 },
      { lat: 42.6, lng: 1.3 },
    ];
    await render(<MapView lines={[{ points: a, color: '#16291F' }, { points: b, color: '#2F5D7C' }]} />);
    await waitFor(() => expect(made.lines).toHaveLength(2));
    expect(made.lines).toEqual([expect.objectContaining({ path: a, strokeColor: '#16291F' }), expect.objectContaining({ path: b, strokeColor: '#2F5D7C' })]);
    expect(made.markers).toHaveLength(2);
    expect(made.maps[0].fitBounds).toHaveBeenCalled();
    expect(extended).toEqual([...a, ...b]);
    extend.mockRestore();
  });

  it('draws clickable markers in two tones, keeps the page scrolling, and reports which was tapped', async () => {
    mockEnv.googleMapsKey = 'AIzaTest';
    const onMarkerPress = jest.fn();
    const markers = [
      { lat: 42.2, lng: 1.7, tone: 'past' as const, label: 'Pedraforca' },
      { lat: 42.4, lng: 2.1, tone: 'upcoming' as const, label: 'Puigmal' },
    ];
    await render(<MapView markers={markers} onMarkerPress={onMarkerPress} maxZoom={10} />);
    await waitFor(() => expect(made.markers).toHaveLength(2));
    const m = made.maps[0];
    expect(m.opts).toMatchObject({ gestureHandling: 'cooperative' });
    const [a, b] = made.markers.map((mk) => mk.opts as unknown as { clickable: boolean; title: string; icon: { fillColor: string } });
    expect(a).toMatchObject({ clickable: true, title: 'Pedraforca' });
    expect(b).toMatchObject({ clickable: true, title: 'Puigmal' });
    expect(a.icon.fillColor).not.toBe(b.icon.fillColor);
    expect(m.fitBounds).toHaveBeenCalled();

    await act(() => made.markers[1].handlers.click({}));
    expect(onMarkerPress).toHaveBeenLastCalledWith(1);
  });

  it('centres a lone marker at maxZoom', async () => {
    mockEnv.googleMapsKey = 'AIzaTest';
    await render(<MapView markers={[{ lat: 42.2, lng: 1.7 }]} maxZoom={10} />);
    await waitFor(() => expect(made.markers).toHaveLength(1));
    const m = made.maps[0];
    expect(m.center).toEqual({ lat: 42.2, lng: 1.7 });
    expect(m.zoom).toBe(10);
  });

  it('falls back to Leaflet when the Google script fails to load', async () => {
    mockEnv.googleMapsKey = 'AIzaTest';
    mockImportLibrary.mockImplementationOnce(() => Promise.reject(new Error('offline')));
    await render(<MapView />);
    expect(await screen.findByText('leaflet-map')).toBeTruthy();
    // Later maps on the page go straight to Leaflet.
    await screen.unmount();
    mockImportLibrary.mockClear();
    await render(<MapView />);
    expect(screen.getByText('leaflet-map')).toBeTruthy();
    expect(mockImportLibrary).not.toHaveBeenCalled();
  });

  it('falls back to Leaflet when Google rejects the key', async () => {
    mockEnv.googleMapsKey = 'AIzaBad';
    await render(<MapView />);
    await waitFor(() => expect(made.maps).toHaveLength(1));
    await act(() => (window as unknown as { gm_authFailure: () => void }).gm_authFailure());
    expect(await screen.findByText('leaflet-map')).toBeTruthy();
  });
});
