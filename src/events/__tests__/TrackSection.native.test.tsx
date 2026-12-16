import { render, screen } from '@testing-library/react-native';

import { RouteSection } from '@/events/RouteSection';
import { hasTrackSection, TrackSection, trackUrlsOf } from '@/events/TrackSection';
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
  await render(<TrackSection label="Track" tracks={tracks} trackUrls={[]} />);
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
  expect(hasTrackSection([], [])).toBe(false);
  expect(hasTrackSection([], ['https://www.wikiloc.com/x-1'])).toBe(true);
  expect(hasTrackSection([{ id: 't1', path: 'e1/a.gpx', name: 'A', position: 0 }], [])).toBe(true);
});

it('lists every Wikiloc link of the event, each named after its trail', async () => {
  await render(
    <TrackSection
      label="Track"
      tracks={[]}
      trackUrls={['https://ca.wikiloc.com/rutes/pujada-pica-1', 'https://ca.wikiloc.com/rutes/baixada-pica-2']}
    />,
  );
  expect(screen.getByRole('link', { name: 'Wikiloc · Pujada pica →' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Wikiloc · Baixada pica →' })).toBeTruthy();
});

it('one link keeps the plain label', async () => {
  await render(<TrackSection label="Track" tracks={[]} trackUrls={['https://ca.wikiloc.com/rutes/pica-1']} />);
  expect(screen.getByRole('link', { name: 'Veure el track a Wikiloc →' })).toBeTruthy();
});

it("the links are the event's, else the crònica's legacy link", () => {
  const none = { track_url: null, track_urls: [] };
  const event = { track_url: 'https://ca.wikiloc.com/a-1', track_urls: ['https://ca.wikiloc.com/a-1', 'https://ca.wikiloc.com/b-2'] };
  expect(trackUrlsOf(event, 'https://ca.wikiloc.com/old-3')).toEqual(['https://ca.wikiloc.com/a-1', 'https://ca.wikiloc.com/b-2']);
  expect(trackUrlsOf(none, 'https://ca.wikiloc.com/old-3')).toEqual(['https://ca.wikiloc.com/old-3']);
  expect(trackUrlsOf({ track_url: 'https://ca.wikiloc.com/c-4' }, null)).toEqual(['https://ca.wikiloc.com/c-4']);
  expect(trackUrlsOf(none, null)).toEqual([]);
});
