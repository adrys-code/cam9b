import { startActivityAsync } from 'expo-intent-launcher';

// Instagram's "send in Direct" screen: it takes plain text (our message with its link).
const INSTAGRAM = 'com.instagram.android';
const DIRECT_SHARE = 'com.instagram.direct.share.handler.DirectShareHandlerActivity';

/**
 * Opens Instagram Direct with the message, to pick who gets it. False when Instagram is not
 * installed or that screen is gone (Instagram renamed it): the caller opens the share sheet instead.
 */
export async function shareToInstagram(text: string): Promise<boolean> {
  try {
    await startActivityAsync('android.intent.action.SEND', {
      type: 'text/plain',
      packageName: INSTAGRAM,
      className: DIRECT_SHARE,
      extra: { 'android.intent.extra.TEXT': text },
    });
    return true;
  } catch {
    return false;
  }
}
