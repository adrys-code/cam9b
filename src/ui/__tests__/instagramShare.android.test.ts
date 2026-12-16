import { startActivityAsync } from 'expo-intent-launcher';

import { shareToInstagram } from '@/ui/instagramShare.android';

jest.mock('expo-intent-launcher', () => ({ startActivityAsync: jest.fn() }));

beforeEach(() => jest.clearAllMocks());

it('sends the text straight to Instagram Direct', async () => {
  (startActivityAsync as jest.Mock).mockResolvedValue({ resultCode: 0 });
  expect(await shareToInstagram('*Canigó*\nhttps://cam9b.pages.dev/events/e1')).toBe(true);
  expect(startActivityAsync).toHaveBeenCalledWith('android.intent.action.SEND', {
    type: 'text/plain',
    packageName: 'com.instagram.android',
    className: 'com.instagram.direct.share.handler.DirectShareHandlerActivity',
    extra: { 'android.intent.extra.TEXT': '*Canigó*\nhttps://cam9b.pages.dev/events/e1' },
  });
});

it('says false when Instagram is not installed (or its screen moved)', async () => {
  (startActivityAsync as jest.Mock).mockRejectedValue(new Error('ActivityNotFoundException'));
  expect(await shareToInstagram('hola')).toBe(false);
});
