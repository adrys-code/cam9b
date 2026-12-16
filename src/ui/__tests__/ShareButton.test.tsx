import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Linking, Platform, Share } from 'react-native';

import { initI18n } from '@/i18n';
import { env } from '@/lib/env';
import { ShareButton } from '@/ui/ShareButton';

const url = `${env.siteUrl.replace(/\/+$/, '')}/sortides/e1`;
const content = { title: 'Pedraforca', text: `*Pedraforca*\n\nLlegeix la crònica: ${url}`, url };
const waUrl = `https://wa.me/?text=${encodeURIComponent(content.text)}`;

function setNavigator(key: 'share' | 'clipboard', value: unknown) {
  if (value === undefined) delete (globalThis.navigator as unknown as Record<string, unknown>)[key];
  else Object.defineProperty(globalThis.navigator, key, { value, configurable: true });
}

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

beforeAll(() => initI18n('ca'));
afterEach(() => {
  setNavigator('share', undefined);
  setNavigator('clipboard', undefined);
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('shows the «Comparteix» heading (or a custom one) over WhatsApp, Instagram and more options', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  await render(<ShareButton content={content} />);
  expect(screen.getByText('Comparteix')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'WhatsApp' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Instagram' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Més opcions' })).toBeTruthy();
  expect(screen.getByTestId('whatsapp-glyph', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByTestId('instagram-glyph', { includeHiddenElements: true })).toBeTruthy();
  await render(<ShareButton content={content} label="Comparteix la sortida" />);
  expect(screen.getByText('Comparteix la sortida')).toBeTruthy();
});

describe('in the app', () => {
  beforeEach(() => jest.replaceProperty(Platform, 'OS', 'android'));

  it('WhatsApp opens WhatsApp with the whole message', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<ShareButton content={content} />);
    await press('WhatsApp');
    expect(open).toHaveBeenCalledWith(waUrl);
  });

  it.each(['Instagram', 'Més opcions'])('%s opens the system share sheet (Instagram is there)', async (name) => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await render(<ShareButton content={content} />);
    await press(name);
    expect(share).toHaveBeenCalledWith({ message: content.text });
  });
});

describe('on a phone browser (Web Share)', () => {
  beforeEach(() => jest.replaceProperty(Platform, 'OS', 'web'));

  it.each(['Instagram', 'Més opcions'])('%s opens the browser share sheet', async (name) => {
    const share = jest.fn().mockResolvedValue(undefined);
    setNavigator('share', share);
    await render(<ShareButton content={content} />);
    await press(name);
    expect(share).toHaveBeenCalledWith({ title: 'Pedraforca', text: content.text });
  });

  it('keeps quiet when the share sheet is cancelled', async () => {
    setNavigator('share', jest.fn().mockRejectedValue(Object.assign(new Error('x'), { name: 'AbortError' })));
    await render(<ShareButton content={content} />);
    await press('Més opcions');
    expect(screen.queryByText(/Alguna cosa ha fallat/)).toBeNull();
    expect(screen.queryByText('Enllaç copiat')).toBeNull();
  });
});

describe('on a desktop browser (no Web Share)', () => {
  beforeEach(() => jest.replaceProperty(Platform, 'OS', 'web'));

  it('WhatsApp opens wa.me with the message', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<ShareButton content={content} />);
    await press('WhatsApp');
    expect(open).toHaveBeenCalledWith(waUrl);
  });

  it('the last button copies the link and says so for a moment', async () => {
    jest.useFakeTimers();
    const writeText = jest.fn().mockResolvedValue(undefined);
    setNavigator('clipboard', { writeText });
    await render(<ShareButton content={content} />);
    expect(screen.queryByRole('button', { name: 'Més opcions' })).toBeNull();
    await press("Copia l'enllaç");
    expect(writeText).toHaveBeenCalledWith(url);
    expect(await screen.findByText('Enllaç copiat')).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    await waitFor(() => expect(screen.queryByText('Enllaç copiat')).toBeNull());
  });

  it('Instagram copies the link, says to paste it, and opens Instagram', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    setNavigator('clipboard', { writeText });
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<ShareButton content={content} />);
    await press('Instagram');
    expect(writeText).toHaveBeenCalledWith(url);
    expect(await screen.findByText("Enllaç copiat: enganxa'l al missatge d'Instagram")).toBeTruthy();
    expect(open).toHaveBeenCalledWith('https://www.instagram.com/direct/inbox/');
  });
});
