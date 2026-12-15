import { Platform, Share } from 'react-native';

import { env } from '@/lib/env';

import { shareLink } from '../share';

const url = `${env.siteUrl.replace(/\/+$/, '')}/sortides/e1`;
const content = { title: 'Pedraforca', text: `*Pedraforca*\n7 novembre 2026\n\nLlegeix la crònica: ${url}`, url };

// Node has a global navigator without share/clipboard: add them per test and take them away again.
function setNavigatorShare(fn: jest.Mock | undefined) {
  if (fn) Object.defineProperty(globalThis.navigator, 'share', { value: fn, configurable: true });
  else delete (globalThis.navigator as { share?: unknown }).share;
}

afterEach(() => {
  setNavigatorShare(undefined);
  jest.restoreAllMocks();
});

describe('shareLink', () => {
  it('opens the system share sheet in the app with the whole message', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await expect(shareLink(content)).resolves.toBe('shared');
    expect(share).toHaveBeenCalledWith({ message: content.text });
  });

  it('uses the Web Share API with the whole message, so the link stays at the end of it', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const share = jest.fn().mockResolvedValue(undefined);
    setNavigatorShare(share);
    await expect(shareLink(content)).resolves.toBe('shared');
    expect(share).toHaveBeenCalledTimes(1);
    // No `url` field: Android share targets (WhatsApp…) would put it at the top and leave the
    // message ending in "Més informació i inscripcions:". The link in the text builds the preview.
    expect(share).toHaveBeenCalledWith({ title: 'Pedraforca', text: content.text });
    const arg = share.mock.calls[0][0];
    expect(arg).not.toHaveProperty('url');
    expect(arg.text.trimEnd().endsWith(url)).toBe(true);
  });

  it('treats a cancelled share sheet as no error', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    setNavigatorShare(jest.fn().mockRejectedValue(Object.assign(new Error('cancelled'), { name: 'AbortError' })));
    await expect(shareLink(content)).resolves.toBe('cancelled');
  });

  it('passes on other Web Share errors', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    setNavigatorShare(jest.fn().mockRejectedValue(Object.assign(new Error('nope'), { name: 'NotAllowedError' })));
    await expect(shareLink(content)).rejects.toThrow('nope');
  });

  it('asks for the menu (WhatsApp / copy link) on a browser without Web Share', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const share = jest.spyOn(Share, 'share');
    await expect(shareLink(content)).resolves.toBe('menu');
    expect(share).not.toHaveBeenCalled();
  });
});
