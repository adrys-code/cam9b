import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { initI18n } from '@/i18n';
import { PlacesMap } from '@/sortides/PlacesMap';
import type { OutingPlaceRow } from '@/sortides/places';
import { listOutingPlaces } from '@/sortides/placesApi';
import type { MapViewProps } from '@/ui/map/types';

jest.mock('@/sortides/placesApi', () => ({ listOutingPlaces: jest.fn() }));
// Fake map: one button per marker (named by its label and tone), and the props it got.
const mockMapProps: { last?: MapViewProps } = {};
jest.mock('@/ui/map/MapView', () => ({
  MAP_SUPPORTED: true,
  MapView: (props: MapViewProps) => {
    const { Pressable, Text } = jest.requireActual('react-native');
    mockMapProps.last = props;
    return (props.markers ?? []).map((m, i) => (
      <Pressable key={i} accessibilityRole="button" onPress={() => props.onMarkerPress?.(i)}>
        <Text>{`pin ${m.label} ${m.tone}`}</Text>
      </Pressable>
    ));
  },
}));
jest.mock('expo-router', () => ({
  usePathname: () => '/',
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text accessibilityRole="link" accessibilityHint={href}>{children}</Text>;
  },
}));

const mocked = listOutingPlaces as jest.Mock;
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

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-15T12:00:00Z'), doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'nextTick', 'queueMicrotask'] });
  mocked.mockReset();
  mockMapProps.last = undefined;
});
afterEach(() => jest.useRealTimers());

it('pins every place: past and upcoming, merged by spot, with a legend', async () => {
  mocked.mockResolvedValue([
    row({ id: 'a', title: 'Pedraforca 2025', starts_at: '2025-05-10T07:00:00Z' }),
    row({ id: 'b', title: 'Pedraforca 2026', starts_at: '2026-05-10T07:00:00Z' }),
    row({ id: 'c', title: 'Puigmal hivernal', starts_at: '2027-01-20T07:00:00Z', destination: 'Puigmal', destination_lat: 42.3833, destination_lng: 2.1167 }),
  ]);
  await render(<PlacesMap reportIds={['b']} />);
  expect(await screen.findByText('pin Pedraforca past')).toBeTruthy();
  expect(screen.getByText('pin Puigmal upcoming')).toBeTruthy();
  expect(screen.getByRole('header', { name: 'On hem estat i on anirem' })).toBeTruthy();
  expect(screen.getByText('Fetes')).toBeTruthy();
  expect(screen.getByText('Properes')).toBeTruthy();
  // Never the scroll-trapping picker mode.
  expect(mockMapProps.last?.onPress).toBeUndefined();
  expect(mockMapProps.last?.maxZoom).toBe(10);
});

it('tapping a pin shows the place, dates and outings linking to the crònica or the outing', async () => {
  mocked.mockResolvedValue([
    row({ id: 'a', title: 'Pedraforca 2025', starts_at: '2025-05-10T07:00:00Z' }),
    row({ id: 'b', title: 'Pedraforca 2026', starts_at: '2026-05-10T07:00:00Z' }),
    row({ id: 'c', title: 'Tornem al Pedraforca', starts_at: '2027-02-20T07:00:00Z' }),
  ]);
  await render(<PlacesMap reportIds={['b']} />);
  await fireEvent.press(await screen.findByText('pin Pedraforca past'));
  expect(screen.getByRole('header', { name: 'Pedraforca' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Pedraforca 2026' }).props.accessibilityHint).toBe('/sortides/b');
  expect(screen.getByRole('link', { name: 'Pedraforca 2025' }).props.accessibilityHint).toBe('/events/a');
  expect(screen.getByRole('link', { name: 'Tornem al Pedraforca' }).props.accessibilityHint).toBe('/events/c');
  // Dates: the year only when it is not this year; upcoming ones are tagged.
  expect(screen.getByText('10 maig')).toBeTruthy();
  expect(screen.getByText('10 maig 2025')).toBeTruthy();
  expect(screen.getByText('Propera · 20 febr. 2027')).toBeTruthy();
});

it('hides the section when no outing has a pin', async () => {
  mocked.mockResolvedValue([row({ id: 'a', destination_lat: null, destination_lng: null })]);
  await render(<PlacesMap />);
  await waitFor(() => expect(mocked).toHaveBeenCalled());
  expect(screen.queryByText('On hem estat')).toBeNull();
  expect(mockMapProps.last).toBeUndefined();
});

it('shows only the legend entries it uses', async () => {
  mocked.mockResolvedValue([row({ id: 'a' })]);
  await render(<PlacesMap />);
  expect(await screen.findByText('pin Pedraforca past')).toBeTruthy();
  expect(screen.getByText('Fetes')).toBeTruthy();
  expect(screen.queryByText('Properes')).toBeNull();
});
