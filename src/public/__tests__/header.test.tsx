import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { PublicHeader } from '@/public/PublicHeader';
import { initI18n } from '@/i18n';
import { useAuth } from '@/auth/AuthProvider';

let mockWidth = 1400;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 900, scale: 1, fontScale: 1 }),
}));
jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  usePathname: () => '/sortides',
  Link: ({ children, href, asChild: _asChild, ...rest }: { children: React.ReactNode; href: string; asChild?: boolean }) => {
    const { Text, View } = require('react-native');
    return (
      <View testID={`link:${href}`} {...rest}>
        {typeof children === 'string' ? <Text>{children}</Text> : children}
      </View>
    );
  },
}));

const mockChangeLanguage = jest.fn();
const asRole = (role: 'anon' | 'user' | 'member' | 'admin') =>
  (useAuth as jest.Mock).mockReturnValue({ role, profile: null, session: role === 'anon' ? null : {}, changeLanguage: mockChangeLanguage });

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  mockWidth = 1400;
  asRole('anon');
});

describe('PublicHeader', () => {
  it('the language switch goes through the auth picker (saved to the profile when signed in)', async () => {
    mockChangeLanguage.mockClear();
    asRole('admin');
    await render(<PublicHeader />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Castellano' }));
    expect(mockChangeLanguage).toHaveBeenCalledWith('es');
  });

  it('shows the CAM 9B wordmark next to the logo, both linking home', async () => {
    await render(<PublicHeader />);
    const home = screen.getByTestId('link:/');
    expect(home).toContainElement(screen.getByText('CAM 9B'));
    expect(home).toContainElement(screen.getByLabelText('CAM 9B'));
  });

  it('links Calendari, Sortides and Esdeveniments as separate pages, in that order', async () => {
    await render(<PublicHeader />);
    expect(screen.getByTestId('link:/calendari')).toContainElement(screen.getByText('Calendari'));
    expect(screen.getByTestId('link:/sortides')).toContainElement(screen.getByText('Sortides'));
    expect(screen.getByTestId('link:/esdeveniments')).toContainElement(screen.getByText('Esdeveniments'));
    const nav = within(screen.getByTestId('site-nav'));
    const order = nav.getAllByTestId(/^link:/).map((l) => l.props.testID as string);
    expect(order.filter((x) => ['link:/calendari', 'link:/sortides', 'link:/esdeveniments'].includes(x))).toEqual([
      'link:/calendari',
      'link:/sortides',
      'link:/esdeveniments',
    ]);
  });

  it('marks the current section with the mustard underline', async () => {
    await render(<PublicHeader />);
    const active = screen.getByTestId('link:/sortides');
    expect(active.props.style.borderBottomColor).toBe('#E0B23A');
    expect(screen.getByTestId('link:/calendari').props.style.borderBottomColor).toBe('transparent');
  });

  it('shows Material to members and Admin to admins only', async () => {
    await render(<PublicHeader />);
    expect(screen.queryByText('Material')).toBeNull();
    expect(screen.queryByText('Admin')).toBeNull();

    asRole('member');
    await render(<PublicHeader />);
    expect(screen.getByTestId('link:/material')).toContainElement(screen.getByText('Material'));
    expect(screen.queryByText('Admin')).toBeNull();

    asRole('admin');
    await render(<PublicHeader />);
    expect(screen.getByText('Material')).toBeTruthy();
    expect(screen.getByTestId('link:/admin')).toContainElement(screen.getByText('Admin'));
  });

  it('shows "+ Crear" only to members, and "Vull ser soci" only to non-members', async () => {
    await render(<PublicHeader />);
    expect(screen.queryByText('+ Crear')).toBeNull();
    expect(screen.getByRole('button', { name: 'Vull ser soci' })).toBeTruthy();
    asRole('member');
    await render(<PublicHeader />);
    expect(screen.getByText('+ Crear')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Vull ser soci' })).toBeNull();
  });

  it('keeps everything on one row on a wide screen', async () => {
    await render(<PublicHeader />);
    expect(screen.getByTestId('site-nav').props.style.width).not.toBe('100%');
  });

  it('puts the links on their own full-width row on a phone, after the brand and the language switch', async () => {
    mockWidth = 390;
    await render(<PublicHeader />);
    const nav = screen.getByTestId('site-nav');
    expect(nav.props.style.width).toBe('100%');
    const top = screen.getByTestId('header-top');
    expect(top).toContainElement(screen.getByText('CAM 9B'));
    expect(top).toContainElement(screen.getByRole('radio', { name: 'Català' }));
    expect(top).not.toContainElement(nav);
    expect(nav).toContainElement(screen.getByText('Calendari'));
  });
});
