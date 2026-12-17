import { act, render, screen, within } from '@testing-library/react-native';

import QuiSomScreen from '@/app/(public)/qui-som';
import EventsScreen from '@/app/esdeveniments';
import { useAuth } from '@/auth/AuthProvider';
import { initI18n } from '@/i18n';
import { colors } from '@/theme/tokens';
import { TestEditProvider } from '../EditProvider';
import { replaceSections, resetSectionsStore } from '../store';

jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('@/events/api', () => ({ listUpcoming: jest.fn().mockResolvedValue([]), listPast: jest.fn().mockResolvedValue([]), coverUrl: () => null }));
jest.mock('@/sortides/api', () => ({ listReports: jest.fn().mockResolvedValue([]) }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  usePathname: () => '/',
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => {
    const { Text, View } = require('react-native');
    return <View testID={`link:${href}`}>{typeof children === 'string' ? <Text>{children}</Text> : children}</View>;
  },
}));

const row = (address: string, over: object = {}) => ({ address, texts: {}, cols: null, bg: null, photos: null, ...over });

beforeAll(() => initI18n('ca'));
beforeEach(async () => {
  (useAuth as jest.Mock).mockReturnValue({ role: 'anon', profile: null, session: null });
  await act(async () => resetSectionsStore());
});

describe('Qui som', () => {
  it('has an EDITAR for each of its seven sections in edit mode', async () => {
    await render(
      <TestEditProvider>
        <QuiSomScreen />
      </TestEditProvider>,
    );
    expect(screen.getAllByText('Editar')).toHaveLength(7);
  });

  it('shows a saved page title and an intro under it', async () => {
    await act(async () => replaceSections([row('qui-som/capcalera', { texts: { ca: { title: 'El CAM 9B', text: 'Benvinguts.' } } })]));
    await render(<QuiSomScreen />);
    expect(screen.getByRole('header', { name: /^El CAM 9B/ })).toBeTruthy();
    expect(screen.getByText('Benvinguts.')).toBeTruthy();
  });

  it('keeps a paper gap above the footer when the last section turns ink', async () => {
    await act(async () => replaceSections([row('qui-som/fotos', { bg: 'ink' })]));
    await render(<QuiSomScreen />);
    expect(within(screen.getByTestId('section:qui-som/fotos')).getByTestId('section-footer-gap')).toHaveStyle({ backgroundColor: colors.paper });
  });

  it('separates paper sections with the content-width rule, but not under the photo header', async () => {
    const rule = (address: string) => within(screen.getByTestId(`section:${address}`)).queryByTestId('section-rule');
    await render(<QuiSomScreen />);
    expect(screen.getByTestId('page-header-band')).toBeTruthy();
    expect(screen.queryByText(/CAM 9B · Nou Barris/i)).toBeNull();
    expect(rule('qui-som/club')).toBeNull();
    expect(rule('qui-som/historia')).toBeTruthy();
    // «Com funcionem» is an ink band: the section under it needs no rule.
    expect(rule('qui-som/que-fem')).toBeNull();
    await act(async () => replaceSections([row('qui-som/capcalera', { bg: 'paper' })]));
    expect(rule('qui-som/club')).toBeTruthy();
  });

  it('hides the club photo with one column', async () => {
    await act(async () => replaceSections([row('qui-som/club', { cols: 1 })]));
    await render(<QuiSomScreen />);
    // Only the copy in the photo grid is left.
    expect(screen.getAllByRole('imagebutton', { name: /Paella/ })).toHaveLength(1);
  });
});

describe('Esdeveniments', () => {
  it('shows nothing editable to visitors', async () => {
    await render(<EventsScreen />);
    expect(screen.queryByText('Editar')).toBeNull();
  });

  it('turns the page top into an ink band with the saved title', async () => {
    await act(async () => replaceSections([row('esdeveniments/capcalera', { bg: 'ink', texts: { ca: { accent: '' } } })]));
    await render(<EventsScreen />);
    expect(screen.getByTestId('page-header-band')).toHaveStyle({ backgroundColor: colors.ink });
    expect(screen.getByRole('header', { name: 'Esdeveniments' })).toBeTruthy();
  });

  it('keeps the closing calendar band off the footer when an admin makes it ink', async () => {
    await act(async () => replaceSections([row('esdeveniments/calendari', { bg: 'ink' })]));
    await render(<EventsScreen />);
    expect(within(screen.getByTestId('section:esdeveniments/calendari')).getByTestId('section-footer-gap')).toBeTruthy();
  });
});
