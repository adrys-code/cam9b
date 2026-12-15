import { render, screen } from '@testing-library/react-native';

import { RouteSection } from '@/events/RouteSection';
import { hasTrackSection, TrackSection } from '@/events/TrackSection';
import { trackColorAt } from '@/events/track';
import { initI18n } from '@/i18n';

// Native: the real MapView.tsx / GoogleMapEmbed.tsx over the react-native-maps mock (no web stub).
jest.mock('@/events/trackApi', () => ({
  listTracks: jest.fn().mockResolvedValue([]),
  loadGpx: jest.fn().mockResolvedValue(null),
  gpxDownloadUrl: jest.fn().mockResolvedValue(null),
}));

beforeAll(() => initI18n('ca'));

it('draws every GPX track on the native map, one polyline each in its own colour', async () => {
  const { loadGpx } = jest.requireMock('@/events/trackApi');
  loadGpx
    .mockResolvedValueOnce('<gpx><trkpt lat="42.6" lon="1.4"/><trkpt lat="42.61" lon="1.41"/><trkpt lat="42.62" lon="1.42"/></gpx>')
    .mockResolvedValueOnce('<gpx><trkpt lat="42.62" lon="1.42"/><trkpt lat="42.6" lon="1.43"/></gpx>');
  const tracks = [
    { id: 't1', path: 'e1/pujada.gpx', name: 'Pujada', position: 0 },
    { id: 't2', path: 'e1/baixada.gpx', name: 'Baixada', position: 1 },
  ];
  await render(<TrackSection label="Track" tracks={tracks} trackUrl={null} />);
  const lines = await screen.findAllByTestId('rn-polyline');
  expect(lines.map((l) => [l.props.coordinates.length, l.props.strokeColor])).toEqual([
    [3, trackColorAt(0)],
    [2, trackColorAt(1)],
  ]);
  expect(screen.getByTestId('rn-map').props.accessibilityLabel).toBe('Mapa de la ruta');
});

it('"Com arribar" shows the meeting point and destination pins on the native map', async () => {
  await render(<RouteSection label="Com arribar" from={{ lat: 41.437, lng: 2.166 }} to={{ lat: 42.66, lng: 1.4 }} />);
  const pins = await screen.findAllByTestId('rn-marker');
  expect(pins.map((m) => m.props.coordinate)).toEqual([
    { latitude: 41.437, longitude: 2.166 },
    { latitude: 42.66, longitude: 1.4 },
  ]);
});

it('"Track" shows with a GPX or a Wikiloc link, and never falls back to the pins', () => {
  expect(hasTrackSection([], null)).toBe(false);
  expect(hasTrackSection([], 'https://www.wikiloc.com/x-1')).toBe(true);
  expect(hasTrackSection([{ id: 't1', path: 'e1/a.gpx', name: 'A', position: 0 }], null)).toBe(true);
});
