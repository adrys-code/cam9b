/**
 * Sends a message straight to Instagram. Only the Android app can (instagramShare.android.ts): on
 * iOS and the web Instagram takes no text from outside, so this says false and the caller falls back.
 */
export async function shareToInstagram(_text: string): Promise<boolean> {
  return false;
}
