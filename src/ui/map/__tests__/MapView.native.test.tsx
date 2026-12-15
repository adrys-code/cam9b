import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as maps from 'react-native-maps';
import { MAP_SUPPORTED, MapView } from '../MapView';
import { deltaForZoom } from '../nativeMap';
import { DEFAULT_CENTER } from '../types';

// The root __mocks__/react-native-maps.tsx stand-in; its imperative handle records camera moves.
const { mapHandle } = maps as unknown as { mapHandle: Record<string, jest.Mock> };

// The jest-expo default platform is iOS (Apple Maps, no key needed), so the native map is on.
const ready = async () => {
  await act(async () => {
    screen.getByTestId('rn-map').props.onMapReady();
  });
};
const markers = () => screen.queryAllByTestId('rn-marker');

beforeEach(() => jest.clearAllMocks());

it('is supported on native', () => {
  expect(MAP_SUPPORTED).toBe(true);
});

it('without anything to show, looks at the club (default centre and zoom), read-only', async () => {
  await render(<MapView accessibilityLabel="Mapa" />);
  const map = screen.getByTestId('rn-map');
  expect(map.props.accessibilityLabel).toBe('Mapa');
  expect(map.props.initialRegion).toMatchObject({ latitude: DEFAULT_CENTER.lat, longitude: DEFAULT_CENTER.lng, latitudeDelta: deltaForZoom(13) });
  // Every map pans with one finger (owner's call): the page scrolls by swiping outside the map.
  expect(map.props.scrollEnabled).toBe(true);
  expect(map.props.zoomControlEnabled).toBe(true);
  expect(map.props.onPress).toBeUndefined();
  expect(markers()).toHaveLength(0);
});

it('draws a GPX line with a small start dot and frames it', async () => {
  const line = [
    { lat: 42.5, lng: 1.4 },
    { lat: 42.6, lng: 1.45 },
    { lat: 42.7, lng: 1.5 },
  ];
  await render(<MapView line={line} />);
  const poly = screen.getByTestId('rn-polyline');
  expect(poly.props.coordinates).toEqual(line.map((p) => ({ latitude: p.lat, longitude: p.lng })));
  expect(markers()).toHaveLength(1);
  expect(markers()[0].props.coordinate).toEqual({ latitude: 42.5, longitude: 1.4 });
  expect(screen.getByTestId('rn-map').props.initialRegion.latitude).toBeCloseTo(42.6);
  await ready();
  expect(mapHandle.animateToRegion).toHaveBeenCalledWith(expect.objectContaining({ latitude: expect.closeTo(42.6) }), 0);
});

it('draws fixed pins', async () => {
  await render(<MapView pins={[{ lat: 41.4, lng: 2.1 }, { lat: 42.2, lng: 1.7 }]} />);
  expect(markers().map((m) => m.props.coordinate)).toEqual([
    { latitude: 41.4, longitude: 2.1 },
    { latitude: 42.2, longitude: 1.7 },
  ]);
  expect(screen.queryByTestId('rn-polyline')).toBeNull();
});

it('tapping a marker calls onMarkerPress with its index, named by its label', async () => {
  const onMarkerPress = jest.fn();
  await render(
    <MapView
      markers={[
        { lat: 42.2, lng: 1.7, tone: 'past', label: 'Pedraforca' },
        { lat: 42.4, lng: 2.1, tone: 'upcoming', label: 'Puigmal' },
      ]}
      onMarkerPress={onMarkerPress}
      maxZoom={10}
    />,
  );
  expect(markers().map((m) => m.props.accessibilityLabel)).toEqual(['Pedraforca', 'Puigmal']);
  await fireEvent.press(markers()[1]);
  expect(onMarkerPress).toHaveBeenCalledWith(1);
});

it('picker: a tap on the map gives the rounded point; marker taps are ignored; the pin drags', async () => {
  const onPress = jest.fn();
  await render(<MapView pin={{ lat: 41.5, lng: 2.2 }} onPress={onPress} />);
  const map = screen.getByTestId('rn-map');
  expect(map.props.scrollEnabled).toBe(true);
  expect(map.props.initialRegion).toMatchObject({ latitude: 41.5, longitude: 2.2 });
  await fireEvent.press(map, { nativeEvent: { coordinate: { latitude: 41.12345678, longitude: 2.12345678 } } });
  expect(onPress).toHaveBeenLastCalledWith({ lat: 41.123457, lng: 2.123457 });
  await fireEvent.press(map, { nativeEvent: { action: 'marker-press', coordinate: { latitude: 1, longitude: 1 } } });
  expect(onPress).toHaveBeenCalledTimes(1);
  const pin = markers()[0];
  expect(pin.props.draggable).toBe(true);
  await fireEvent(pin, 'dragEnd', { nativeEvent: { coordinate: { latitude: 41.7, longitude: 2.3 } } });
  expect(onPress).toHaveBeenLastCalledWith({ lat: 41.7, lng: 2.3 });
});

it('picker: a new centre (search result) moves the camera, keeping a closer zoom', async () => {
  const { rerender } = await render(<MapView center={{ lat: 41, lng: 2 }} zoom={16} onPress={() => {}} />);
  await ready();
  await rerender(<MapView center={{ lat: 42, lng: 1 }} zoom={16} onPress={() => {}} />);
  await act(async () => {});
  expect(mapHandle.animateCamera).toHaveBeenLastCalledWith({ center: { latitude: 42, longitude: 1 }, zoom: 16 }, { duration: 0 });
});

it('a fixed pin (detail) is not draggable', async () => {
  await render(<MapView pin={{ lat: 41.5, lng: 2.2 }} />);
  expect(markers()[0].props.draggable).toBe(false);
});
