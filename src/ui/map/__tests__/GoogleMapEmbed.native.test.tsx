import { render, screen } from '@testing-library/react-native';

import { EMBED_SUPPORTED, GoogleMapEmbed } from '../GoogleMapEmbed';
import { deltaForZoom } from '../nativeMap';

// Native: the read-only "embed" is the native map (react-native-maps, mocked).
const markers = () => screen.queryAllByTestId('rn-marker');

it('is supported on native', () => {
  expect(EMBED_SUPPORTED).toBe(true);
});

it('shows a pin at the given zoom, named by its title, in a box of the given height', async () => {
  await render(<GoogleMapEmbed target={{ pin: { lat: 41.44, lng: 2.17 } }} zoom={16} height={440} title="Com arribar" bordered />);
  const map = screen.getByTestId('rn-map');
  expect(map.props.accessibilityLabel).toBe('Com arribar');
  expect(map.props.scrollEnabled).toBe(false);
  expect(map.props.initialRegion).toMatchObject({ latitude: 41.44, longitude: 2.17, latitudeDelta: deltaForZoom(16) });
  expect(markers().map((m) => m.props.coordinate)).toEqual([{ latitude: 41.44, longitude: 2.17 }]);
  expect(screen.getByTestId('map-embed')).toHaveStyle({ height: 440, borderWidth: 1 });
});

it('a route shows both ends, framed', async () => {
  await render(<GoogleMapEmbed target={{ from: { lat: 41.4, lng: 2.1 }, to: { lat: 42.2, lng: 1.7 } }} title="Mapa" />);
  expect(markers()).toHaveLength(2);
  expect(screen.getByTestId('rn-map').props.initialRegion.latitude).toBeCloseTo(41.8);
});

it('a place known only by its text, or nothing, shows no map (no geocoding on render)', async () => {
  await render(<GoogleMapEmbed target={{ query: 'Pedraforca' }} title="Mapa" />);
  expect(screen.queryByTestId('rn-map')).toBeNull();
  await render(<GoogleMapEmbed target={null} title="Mapa" />);
  expect(screen.queryByTestId('rn-map')).toBeNull();
});
