import { render, screen } from '@testing-library/react-native';

import { initI18n } from '@/i18n';
import { LocationSection } from '@/public/HomeSections';

// The web component (an iframe to Google's keyless embed); jest runs as native by default.
jest.mock('@/ui/map/GoogleMapEmbed', () => jest.requireActual('@/ui/map/GoogleMapEmbed.web'));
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
  it('shows a Google map pinned on the Masia instead of a photo', async () => {
    await render(<LocationSection />);
    const frames = screen.container.queryAll((n) => n.type === 'iframe');
    expect(frames).toHaveLength(1);
    expect(frames[0].props.src).toBe('https://maps.google.com/maps?q=41.4376,2.1693&z=16&hl=ca&output=embed');
    expect(frames[0].props.title).toBe('Mapa de la Masia de la Guineueta');
    expect(screen.getByRole('link', { name: /Obre el mapa|mapa/i })).toBeTruthy();
  });
});
