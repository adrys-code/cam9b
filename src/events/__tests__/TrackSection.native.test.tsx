import { render, screen } from '@testing-library/react-native';

import { RouteSection } from '@/events/RouteSection';
import { hasTrackSection, TrackSection } from '@/events/TrackSection';
import type { EventRow } from '@/events/types';
import { initI18n } from '@/i18n';
import { NO_OUTING_DETAILS, NO_PLACES } from '@/test/events';

// Native: the real MapView.tsx / GoogleMapEmbed.tsx over the react-native-maps mock (no web stub).
jest.mock('@/events/trackApi', () => ({
  loadGpx: jest.fn().mockResolvedValue(null),
  gpxDownloadUrl: jest.fn().mockResolvedValue(null),
}));

const event = {
  id: 'e1',
  type: 'official_outing',
  title: 'Pica d’Estats',
  ...NO_OUTING_DETAILS,
  ...NO_PLACES,
} as unknown as EventRow;

beforeAll(() => initI18n('ca'));

it('draws the GPX track on the native map', async () => {
  const { loadGpx } = jest.requireMock('@/events/trackApi');
  loadGpx.mockResolvedValueOnce('<gpx><trkpt lat="42.6" lon="1.4"/><trkpt lat="42.61" lon="1.41"/><trkpt lat="42.62" lon="1.42"/></gpx>');
  await render(<TrackSection label="Track" event={{ ...event, track_path: 'e1/pica.gpx' }} />);
  const line = await screen.findByTestId('rn-polyline');
  expect(line.props.coordinates).toHaveLength(3);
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

it('"Track" never falls back to the pins', () => {
  expect(hasTrackSection({ ...event, meeting_lat: 41.437, meeting_lng: 2.166, destination_lat: 42.66, destination_lng: 1.4 }, null)).toBe(false);
});
