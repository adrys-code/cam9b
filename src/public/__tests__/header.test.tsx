import { render, screen } from '@testing-library/react-native';

import { PublicHeader } from '@/public/PublicHeader';
import { initI18n } from '@/i18n';
import { useAuth } from '@/auth/AuthProvider';

jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  Link: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => {
    const { View } = require('react-native');
    return (
      <View testID={`link:${href}`} {...rest}>
        {children}
      </View>
    );
  },
}));

beforeAll(() => initI18n('ca'));
beforeEach(() => (useAuth as jest.Mock).mockReturnValue({ role: 'anon', profile: null, session: null }));

describe('PublicHeader', () => {
  it('shows the club wordmark next to the logo', async () => {
    await render(<PublicHeader />);
    expect(screen.getByText('CAM 9 Barris')).toBeTruthy();
    expect(screen.getByLabelText('CAM 9B')).toBeTruthy();
  });

  it('links the logo and wordmark to the home page', async () => {
    await render(<PublicHeader />);
    const home = screen.getByTestId('link:/');
    expect(screen.getByText('CAM 9 Barris')).toBeTruthy();
    expect(home).toContainElement(screen.getByText('CAM 9 Barris'));
    expect(home).toContainElement(screen.getByLabelText('CAM 9B'));
  });
});
