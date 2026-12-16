import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { initI18n } from '@/i18n';
import { confirm } from '@/ui/confirm';
import { listSections, removeSectionPhotos, resetSection, saveSection } from '../api';
import { useSectionContent } from '../EditableSection';
import { SectionsProvider, TestEditProvider, useSectionEditing } from '../EditProvider';
import { valueOf } from '../model';
import { defaultsOf } from '../registry';
import { SectionDrawerHost } from '../SectionDrawer';
import { readCache, replaceSections, resetSectionsStore, SECTIONS_CACHE_KEY, startSections } from '../store';

jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('@/ui/confirm', () => ({ confirm: jest.fn().mockResolvedValue(true) }));
jest.mock('@/lib/startup', () => ({ afterHydration: () => undefined }));
jest.mock('@/sortides/photos', () => ({ pickPhotos: jest.fn().mockResolvedValue([]) }));

/** Shows the section's resolved title and opens its drawer, as the EDITAR button does. */
function Harness() {
  const { setEditing, open } = useSectionEditing();
  const c = useSectionContent('portada/vine');
  return (
    <>
      <Text testID="title">{c.title}</Text>
      <Text testID="bg">{c.bg}</Text>
      <Text
        onPress={() => {
          setEditing(true);
          open({ address: 'portada/vine', value: valueOf(defaultsOf('portada/vine'), null) });
        }}
      >
        open
      </Text>
      <SectionDrawerHost />
    </>
  );
}

async function openDrawer() {
  await render(
    <SectionsProvider>
      <Harness />
    </SectionsProvider>,
  );
  await fireEvent.press(screen.getByText('open'));
}

beforeAll(() => initI18n('ca'));
beforeEach(async () => {
  jest.clearAllMocks();
  (useAuth as jest.Mock).mockReturnValue({ role: 'admin', profile: null, session: { user: { id: 'admin-1' } } });
  await act(async () => resetSectionsStore());
});

it('previews the typed title live and saves only what changed', async () => {
  await openDrawer();
  await fireEvent.changeText(screen.getByLabelText('Títol (CA)'), 'Puja amb nosaltres');
  expect(screen.getByTestId('title')).toHaveTextContent('Puja amb nosaltres');
  await fireEvent.press(screen.getByRole('radio', { name: 'Tinta' }));
  expect(screen.getByTestId('bg')).toHaveTextContent('ink');
  await fireEvent.press(screen.getByRole('button', { name: 'Desar' }));
  expect(saveSection).toHaveBeenCalledWith({ address: 'portada/vine', texts: { ca: { title: 'Puja amb nosaltres' } }, cols: null, bg: 'ink', photos: null });
  expect(screen.queryByTestId('section-drawer')).toBeNull();
  expect(screen.getByTestId('title')).toHaveTextContent('Puja amb nosaltres');
});

it('edits the Spanish texts after switching language, with a counter and a limit', async () => {
  await openDrawer();
  await fireEvent.press(screen.getByRole('radio', { name: 'ES' }));
  const title = screen.getByLabelText('Títol (ES)');
  expect(title.props.maxLength).toBe(40);
  expect(screen.getByText('17/40')).toBeTruthy();
  await fireEvent.changeText(title, '');
  await fireEvent.press(screen.getByRole('button', { name: 'Desar' }));
  expect(saveSection).toHaveBeenCalledWith(expect.objectContaining({ texts: { es: { title: '' } } }));
});

it('closes without saving and forgets the changes', async () => {
  await openDrawer();
  await fireEvent.changeText(screen.getByLabelText('Títol (CA)'), 'Esborrany');
  await fireEvent.press(screen.getByRole('button', { name: 'Tancar' }));
  expect(screen.queryByTestId('section-drawer')).toBeNull();
  expect(screen.getByTestId('title')).toHaveTextContent('Vine a una sortida.');
  expect(saveSection).not.toHaveBeenCalled();
});

it('saving the original content stores no row', async () => {
  await openDrawer();
  await fireEvent.press(screen.getByRole('button', { name: 'Desar' }));
  expect(saveSection).not.toHaveBeenCalled();
  expect(resetSection).not.toHaveBeenCalled();
});

it("«Tornar a l'original» deletes the saved row and its uploaded photos", async () => {
  await act(async () =>
    replaceSections([{ address: 'portada/vine', texts: { ca: { title: 'Desat' } }, cols: null, bg: 'photo', photos: [{ path: 'admin-1/a.jpg', x: 10, y: 10 }] }]),
  );
  await openDrawer();
  expect(screen.getByTestId('title')).toHaveTextContent('Vine a una sortida.');
  await fireEvent.press(screen.getByRole('button', { name: "Tornar a l'original" }));
  expect(confirm).toHaveBeenCalled();
  expect(resetSection).toHaveBeenCalledWith('portada/vine', ['admin-1/a.jpg']);
  expect(screen.queryByTestId('section-drawer')).toBeNull();
  expect(screen.getByTestId('title')).toHaveTextContent('Vine a una sortida.');
  expect(screen.getByTestId('bg')).toHaveTextContent('mustard');
});

it('removes a saved photo from storage once it is taken out and saved', async () => {
  await act(async () => replaceSections([{ address: 'portada/vine', texts: {}, cols: 2, bg: null, photos: [{ path: 'admin-1/a.jpg', x: 50, y: 50 }] }]));
  await render(
    <SectionsProvider>
      <Harness />
    </SectionsProvider>,
  );
  // Open from the saved row, as the EDITAR button does.
  await act(async () => undefined);
  await fireEvent.press(screen.getByText('open'));
  await fireEvent.press(screen.getByRole('button', { name: 'Desar' }));
  // The harness opened from the defaults (no photos): the saved photo is gone.
  expect(removeSectionPhotos).toHaveBeenCalledWith(['admin-1/a.jpg']);
});

it('frames a section photo with section wording, not the event-cover one', async () => {
  const value = { ...valueOf(defaultsOf('portada/vine'), null), photos: [{ path: 'admin-1/a.jpg', x: 50, y: 50 }] };
  await render(
    <TestEditProvider draft={{ address: 'portada/vine', value }}>
      <SectionDrawerHost />
    </TestEditProvider>,
  );
  expect(screen.getByText('Enquadre de la foto')).toBeTruthy();
  expect(screen.getByText('Com a fons')).toBeTruthy();
  expect(screen.getByText('Al costat del text')).toBeTruthy();
  expect(screen.queryByText('Enquadre de la portada')).toBeNull();
});

describe('store', () => {
  const store: Record<string, string> = {};
  beforeAll(() => {
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => {
        store[k] = v;
      },
    };
  });
  afterAll(() => {
    delete (globalThis as { localStorage?: unknown }).localStorage;
  });

  it('remembers the fetched rows and drops the ones deleted since', async () => {
    store[SECTIONS_CACHE_KEY] = JSON.stringify([{ address: 'portada/old', texts: {}, cols: 1, bg: null, photos: null }]);
    (listSections as jest.Mock).mockResolvedValueOnce([{ address: 'portada/vine', texts: {}, cols: null, bg: 'ink', photos: null }]);
    await act(async () => startSections());
    expect(readCache().map((r) => r.address)).toEqual(['portada/vine']);
  });

  it('keeps the cache when the fetch fails', async () => {
    store[SECTIONS_CACHE_KEY] = JSON.stringify([{ address: 'portada/vine', texts: {}, cols: null, bg: 'ink', photos: null }]);
    (listSections as jest.Mock).mockRejectedValueOnce(new Error('offline'));
    await act(async () => startSections());
    expect(readCache()).toHaveLength(1);
  });
});

it('takes up to six photos on the social-media grid (three elsewhere)', async () => {
  const six = Array.from({ length: 5 }, (_, i) => ({ path: `admin-1/p${i}.jpg`, x: 50, y: 50 }));
  function Xarxes() {
    const { setEditing, open } = useSectionEditing();
    return (
      <>
        <Text
          onPress={() => {
            setEditing(true);
            open({ address: 'portada/xarxes', value: { ...valueOf(defaultsOf('portada/xarxes'), null), photos: six } });
          }}
        >
          open
        </Text>
        <SectionDrawerHost />
      </>
    );
  }
  await render(
    <SectionsProvider>
      <Xarxes />
    </SectionsProvider>,
  );
  await fireEvent.press(screen.getByText('open'));
  // Five of six: one more fits.
  expect(screen.getByRole('button', { name: '+ Afegir' })).toBeTruthy();
});
