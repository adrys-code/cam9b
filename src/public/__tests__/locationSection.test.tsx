import { render, screen } from '@testing-library/react-native';

import { initI18n } from '@/i18n';
import { LocationSection } from '@/public/HomeSections';

jest.mock('@/ui/map/MapView', () => ({
  MAP_SUPPORTED: true,
  MapView: (props: { pin: { lat: number; lng: number } }) => {
    const { View: V } = jest.requireActual('react-native');
    return <V testID="location-map" {...{ pin: props.pin }} />;
  },
}));
jest.mock('@/public/useWide', () => ({ ...jest.requireActual('@/public/useWide'), useHydrated: () => true }));

jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('@/events/api', () => ({ listUpcoming: jest.fn().mockResolvedValue([]), coverUrl: () => null }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  usePathname: () => '/',
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => {
    const { Text, View } = require('react-native');
    return <View testID={`link:${href}`}>{typeof children === 'string' ? <Text>{children}</Text> : children}</View>;
  },
}));

(jest.requireMock('@/auth/AuthProvider').useAuth as jest.Mock).mockReturnValue({ role: 'anon', profile: null, session: null });

beforeAll(() => initI18n('ca'));

describe('LocationSection', () => {
  it('shows a map pinned on the Masia instead of a photo', async () => {
    await render(<LocationSection />);
    const map = screen.getByTestId('location-map');
    expect(map.props.pin).toEqual({ lat: 41.4376, lng: 2.1693 });
    expect(screen.getByRole('link', { name: /Obre el mapa|mapa/i })).toBeTruthy();
  });
});
