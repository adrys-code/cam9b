import { fireEvent, render, screen } from '@testing-library/react-native';

import { initI18n } from '@/i18n';
import { PlacesMap } from '@/sortides/PlacesMap';
import { listOutingPlaces } from '@/sortides/placesApi';

// Native: the real MapView.tsx over the react-native-maps mock (not hidden any more).
jest.mock('@/sortides/placesApi', () => ({ listOutingPlaces: jest.fn() }));
jest.mock('expo-router', () => ({
  usePathname: () => '/',
  Link: ({ children }: { children: React.ReactNode }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text accessibilityRole="link">{children}</Text>;
  },
}));

beforeAll(() => initI18n('ca'));

it('shows the outing places as tappable native markers that open their card', async () => {
  (listOutingPlaces as jest.Mock).mockResolvedValue([
    {
      id: 'a',
      title: 'Pedraforca 2025',
      starts_at: '2025-05-10T07:00:00Z',
      type: 'official_outing',
      destination: 'Pedraforca',
      destination_lat: 42.2393,
      destination_lng: 1.7036,
      location: '',
      location_lat: null,
      location_lng: null,
    },
  ]);
  await render(<PlacesMap />);
  const [marker] = await screen.findAllByTestId('rn-marker');
  expect(marker.props.accessibilityLabel).toBe('Pedraforca');
  expect(screen.getByTestId('rn-map').props.onPress).toBeUndefined();
  await fireEvent.press(marker);
  expect(screen.getByRole('header', { name: 'Pedraforca' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Pedraforca 2025' })).toBeTruthy();
});
