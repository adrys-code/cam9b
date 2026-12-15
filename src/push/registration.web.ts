// Web: no push (the app's push is Android only). Same API as registration.ts, so the web bundle
// never loads expo-notifications.
export const ANDROID_CHANNEL_ID = 'default';
export const currentPushToken = (): string | null => null;
export const savePushToken = async (): Promise<boolean> => false;
export const registerForPush = async (): Promise<string | null> => null;
export const unregisterPush = async (): Promise<void> => undefined;
export const isInternalPath = (url: string): boolean => url.startsWith('/') && !url.startsWith('//') && !url.includes('\\');
export const urlFromResponse = (): string | null => null;
