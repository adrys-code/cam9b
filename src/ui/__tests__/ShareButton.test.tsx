import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Linking, Platform, Share } from 'react-native';

import { initI18n } from '@/i18n';
import { env } from '@/lib/env';
import { ShareButton } from '@/ui/ShareButton';

const url = `${env.siteUrl.replace(/\/+$/, '')}/sortides/e1`;
const content = { title: 'Pedraforca', text: `*Pedraforca*\n\nLlegeix la crònica: ${url}`, url };

function setNavigator(key: 'share' | 'clipboard', value: unknown) {
  if (value === undefined) delete (globalThis.navigator as unknown as Record<string, unknown>)[key];
  else Object.defineProperty(globalThis.navigator, key, { value, configurable: true });
}

beforeAll(() => initI18n('ca'));
afterEach(() => {
  setNavigator('share', undefined);
  setNavigator('clipboard', undefined);
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('opens the system share sheet in the app', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  await render(<ShareButton content={content} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Comparteix' }));
  expect(share).toHaveBeenCalledWith({ message: content.text });
  expect(screen.queryByRole('button', { name: 'WhatsApp' })).toBeNull();
});

it('uses the browser share sheet on a phone browser, and no menu', async () => {
  jest.replaceProperty(Platform, 'OS', 'web');
  const share = jest.fn().mockResolvedValue(undefined);
  setNavigator('share', share);
  await render(<ShareButton content={content} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Comparteix' }));
  expect(share).toHaveBeenCalledWith(expect.objectContaining({ title: 'Pedraforca', url }));
  expect(screen.queryByRole('button', { name: 'WhatsApp' })).toBeNull();
});

it('keeps quiet when the share sheet is cancelled', async () => {
  jest.replaceProperty(Platform, 'OS', 'web');
  setNavigator('share', jest.fn().mockRejectedValue(Object.assign(new Error('x'), { name: 'AbortError' })));
  await render(<ShareButton content={content} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Comparteix' }));
  expect(screen.queryByRole('button', { name: 'WhatsApp' })).toBeNull();
  expect(screen.queryByText(/Alguna cosa ha fallat/)).toBeNull();
});

describe('on a desktop browser (no Web Share)', () => {
  beforeEach(() => jest.replaceProperty(Platform, 'OS', 'web'));

  it('shows a menu with WhatsApp, which opens wa.me with the message', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<ShareButton content={content} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Comparteix' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'WhatsApp' }));
    expect(open).toHaveBeenCalledWith(`https://wa.me/?text=${encodeURIComponent(content.text)}`);
  });

  it('copies the link and says so for a moment', async () => {
    jest.useFakeTimers();
    const writeText = jest.fn().mockResolvedValue(undefined);
    setNavigator('clipboard', { writeText });
    await render(<ShareButton content={content} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Comparteix' }));
    await fireEvent.press(await screen.findByRole('button', { name: "Copia l'enllaç" }));
    expect(writeText).toHaveBeenCalledWith(url);
    expect(await screen.findByText('Enllaç copiat')).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    await waitFor(() => expect(screen.queryByText('Enllaç copiat')).toBeNull());
  });

  it('closes the menu when the button is pressed again', async () => {
    await render(<ShareButton content={content} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Comparteix' }));
    expect(await screen.findByRole('button', { name: 'WhatsApp' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Comparteix' }));
    expect(screen.queryByRole('button', { name: 'WhatsApp' })).toBeNull();
  });

  it('takes a custom label (the event page keeps its own)', async () => {
    await render(<ShareButton content={content} label="Compartir a WhatsApp" />);
    expect(screen.getByRole('button', { name: 'Compartir a WhatsApp' })).toBeTruthy();
  });
});
