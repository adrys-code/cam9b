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
