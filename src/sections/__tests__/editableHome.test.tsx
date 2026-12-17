import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import HomeScreen from '@/app/(public)/index';
import { useAuth } from '@/auth/AuthProvider';
import { initI18n } from '@/i18n';
import { colors } from '@/theme/tokens';
import { View } from 'react-native';

import EventsScreen from '@/app/esdeveniments';
import { SiteHeader } from '@/public/SiteHeader';
import { EditBar } from '../EditBar';
import { EditingFrame } from '../SectionDrawer';
import { SectionsProvider, TestEditProvider, type Draft } from '../EditProvider';
import { valueOf } from '../model';
import { defaultsOf } from '../registry';
import { replaceSections, resetSectionsStore } from '../store';

jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('@/events/api', () => ({ listUpcoming: jest.fn().mockResolvedValue([]), listPast: jest.fn().mockResolvedValue([]), coverUrl: () => null }));
jest.mock('@/sortides/api', () => ({ listReports: jest.fn().mockResolvedValue([]) }));
jest.mock('@/sortides/photos', () => ({ pickPhotos: jest.fn().mockResolvedValue([]) }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  usePathname: () => mockPath,
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => {
    const { Text, View } = require('react-native');
    return <View testID={`link:${href}`}>{typeof children === 'string' ? <Text>{children}</Text> : children}</View>;
  },
}));

let mockPath = '/';

const HOME_SECTIONS = ['portada/capcalera', 'portada/qui-som', 'portada/seccions', 'portada/calendari', 'portada/barri', 'portada/vine', 'portada/xarxes', 'portada/on-som'];

beforeAll(() => initI18n('ca'));
beforeEach(async () => {
  (useAuth as jest.Mock).mockReturnValue({ role: 'anon', profile: null, session: null });
  await act(async () => resetSectionsStore());
});

describe('visitors', () => {
  it('see no editing UI at all', async () => {
    await render(
      <SectionsProvider>
        <HomeScreen />
      </SectionsProvider>,
    );
    expect(screen.queryByTestId('section-edit-bar')).toBeNull();
    expect(screen.queryByText('Editar')).toBeNull();
    expect(screen.queryByText('Editar la pàgina')).toBeNull();
  });

  it('members neither', async () => {
    (useAuth as jest.Mock).mockReturnValue({ role: 'member', profile: null, session: null });
    await render(
      <SectionsProvider>
        <HomeScreen />
      </SectionsProvider>,
    );
    expect(screen.queryByTestId('section-edit-bar')).toBeNull();
  });

  it('see the saved texts; an emptied field disappears and the rest keeps its default', async () => {
    await act(async () => replaceSections([{ address: 'portada/qui-som', texts: { ca: { title: 'Som el CAM', label: '' } }, cols: null, bg: null, photos: null }]));
    await render(<HomeScreen />);
    expect(screen.getByRole('header', { name: 'Som el CAM de barri' })).toBeTruthy();
    expect(screen.queryByText('(01) Qui som')).toBeNull();
    expect(screen.getByText(/Som el club de muntanya de Nou Barris des dels anys 80/)).toBeTruthy();
  });

  it('see the social-media grid with our six photos, or the ones an admin picked, each framed on its focal point', async () => {
    await render(<HomeScreen />);
    expect(screen.getAllByRole('link', { name: /^Foto \d a Instagram$/ })).toHaveLength(6);
    await act(async () =>
      replaceSections([{ address: 'portada/xarxes', texts: {}, cols: null, bg: null, photos: [{ path: 'u/x1.jpg', x: 50, y: 20 }, { path: 'u/x2.jpg', x: 50, y: 50 }] }]),
    );
    const tiles = screen.getAllByRole('link', { name: /^Foto \d a Instagram$/ });
    expect(tiles).toHaveLength(2);
    const img = within(tiles[0]).getByTestId('instagram-photo');
    expect(JSON.stringify(img.props.source)).toContain('u/x1.jpg');
    expect(img.props.contentPosition).toEqual({ left: '50%', top: '20%' });
  });

  it('see a section without a saved row exactly as before', async () => {
    await act(async () => replaceSections([{ address: 'portada/vine', texts: {}, cols: null, bg: 'ink', photos: null }]));
    await render(<HomeScreen />);
    expect(screen.getByText('(01) Qui som')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Un club de muntanya de barri' })).toBeTruthy();
  });

  it('get the photo background with the first section photo', async () => {
    await act(async () => replaceSections([{ address: 'portada/vine', texts: {}, cols: null, bg: 'photo', photos: [{ path: 'u/a.jpg', x: 30, y: 70 }] }]));
    await render(<HomeScreen />);
    expect(within(screen.getByTestId('section:portada/vine')).getByTestId('section-bg-photo')).toBeTruthy();
  });

  it('read the event rows on a paper panel when the calendar section turns ink', async () => {
    await act(async () => replaceSections([{ address: 'portada/calendari', texts: {}, cols: null, bg: 'ink', photos: null }]));
    await render(<HomeScreen />);
    expect(within(screen.getByTestId('section:portada/calendari')).getByTestId('section-data-panel')).toHaveStyle({ backgroundColor: colors.paper });
  });
});

describe('the last section and the ink footer', () => {
  it('keeps a paper gap when «On som» turns ink', async () => {
    await act(async () => replaceSections([{ address: 'portada/on-som', texts: {}, cols: null, bg: 'ink', photos: null }]));
    await render(<HomeScreen />);
    expect(within(screen.getByTestId('section:portada/on-som')).getByTestId('section-footer-gap')).toHaveStyle({ backgroundColor: colors.paper });
  });

  it('adds nothing while it stays paper, nor under a section that is not the last', async () => {
    await act(async () => replaceSections([{ address: 'portada/vine', texts: {}, cols: null, bg: 'ink', photos: null }]));
    await render(<HomeScreen />);
    expect(screen.queryByTestId('section-footer-gap')).toBeNull();
  });
});

describe('admins', () => {
  it('get the bar on a page with editable sections', async () => {
    (useAuth as jest.Mock).mockReturnValue({ role: 'admin', profile: null, session: null });
    await render(
      <SectionsProvider>
        <EditingFrame>
          <HomeScreen />
        </EditingFrame>
      </SectionsProvider>,
    );
    expect(screen.getByTestId('section-edit-bar')).toBeTruthy();
    expect(screen.queryByText('Editar')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Editar la pàgina' }));
    expect(screen.getAllByText('Editar')).toHaveLength(HOME_SECTIONS.length);
    expect(screen.getByRole('button', { name: 'Sortir del mode edició' })).toBeTruthy();
  });

  it.each(['/', '/qui-som', '/calendari', '/esdeveniments', '/sortides', '/sortides/'])(
    'get the bar on %s from the first paint, before the page and its sections have mounted',
    async (path) => {
      (useAuth as jest.Mock).mockReturnValue({ role: 'admin', profile: null, session: null });
      mockPath = path;
      await render(
        <SectionsProvider>
          <EditBar />
        </SectionsProvider>,
      );
      expect(screen.getByTestId('section-edit-bar')).toBeTruthy();
      mockPath = '/';
    },
  );

  it.each(['/profile', '/sortides/abc', '/admin/members', '/login'])('get no bar on %s, a page without sections', async (path) => {
    (useAuth as jest.Mock).mockReturnValue({ role: 'admin', profile: null, session: null });
    mockPath = path;
    await render(
      <SectionsProvider>
        <EditBar />
      </SectionsProvider>,
    );
    expect(screen.queryByTestId('section-edit-bar')).toBeNull();
    mockPath = '/';
  });

  it('get the bar once, above the site header, on the home page and on the other pages alike', async () => {
    (useAuth as jest.Mock).mockReturnValue({ role: 'admin', profile: null, session: null });
    // Home draws its header in its own scroll view; the other pages get it from the Stack, which the
    // root layout renders as the frame's child (stood in for here by `SiteHeader` above the page).
    for (const page of [<HomeScreen key="home" />, <View key="other"><SiteHeader /><EventsScreen /></View>]) {
      const { unmount } = await render(
        <SectionsProvider>
          <EditingFrame>{page}</EditingFrame>
        </SectionsProvider>,
      );
      expect(screen.getAllByTestId('section-edit-bar')).toHaveLength(1);
      // Tree order is render order: the bar comes before the header.
      const tree = JSON.stringify(screen.toJSON());
      expect(tree.indexOf('"section-edit-bar"')).toBeGreaterThan(-1);
      expect(tree.indexOf('"section-edit-bar"')).toBeLessThan(tree.indexOf('"header-top"'));
      await unmount();
    }
  });

  it('get no bar from the page itself (no duplicate under the header)', async () => {
    (useAuth as jest.Mock).mockReturnValue({ role: 'admin', profile: null, session: null });
    await render(
      <SectionsProvider>
        <HomeScreen />
      </SectionsProvider>,
    );
    expect(screen.queryByTestId('section-edit-bar')).toBeNull();
  });

  it('get no bar on a page without sections reached from one with them (the Stack keeps the earlier screen mounted)', async () => {
    (useAuth as jest.Mock).mockReturnValue({ role: 'admin', profile: null, session: null });
    mockPath = '/';
    const tree = (
      <SectionsProvider>
        <EditingFrame>
          <HomeScreen />
        </EditingFrame>
      </SectionsProvider>
    );
    const { rerender } = await render(tree);
    expect(screen.getByTestId('section-edit-bar')).toBeTruthy();
    try {
      mockPath = '/login';
      await rerender(
        <SectionsProvider>
          <EditingFrame>
            <HomeScreen />
          </EditingFrame>
        </SectionsProvider>,
      );
      expect(screen.queryByTestId('section-edit-bar')).toBeNull();
    } finally {
      mockPath = '/';
    }
  });

  it('get each EDITAR in a strip of its own above the section, never over its content (the hero logo)', async () => {
    await render(
      <TestEditProvider>
        <HomeScreen />
      </TestEditProvider>,
    );
    for (const a of HOME_SECTIONS) {
      const strip = within(screen.getByTestId(`section:${a}`)).getByTestId('section-edit-strip');
      expect(strip).not.toHaveStyle({ position: 'absolute' });
      expect(within(strip).getByRole('button', { name: /^Editar/ })).not.toHaveStyle({ position: 'absolute' });
    }
  });

  it('open a section with its current content', async () => {
    const open = jest.fn();
    await render(
      <TestEditProvider open={open}>
        <HomeScreen />
      </TestEditProvider>,
    );
    for (const a of HOME_SECTIONS) expect(screen.getByTestId(`section:${a}`)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Editar «Vine a una sortida»' }));
    expect(open).toHaveBeenCalledWith({ address: 'portada/vine', value: valueOf(defaultsOf('portada/vine'), null) });
  });

  it('see their unsaved changes live on the page', async () => {
    const value = valueOf(defaultsOf('portada/vine'), null);
    value.texts.ca.title = 'Puja amb nosaltres';
    value.bg = 'ink';
    const draft: Draft = { address: 'portada/vine', value };
    await render(
      <TestEditProvider draft={draft}>
        <HomeScreen />
      </TestEditProvider>,
    );
    expect(screen.getByRole('header', { name: "Puja amb nosaltres Queda't al club." })).toBeTruthy();
  });
});
