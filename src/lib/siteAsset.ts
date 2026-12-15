import { Platform } from 'react-native';

import { env } from '@/lib/env';

/**
 * A file the website serves (a site path like /seed/…). The web loads it relative to the page;
 * the app has no page to be relative to, so it fetches it from the website. Absolute URLs pass.
 */
export function siteAsset(path: string): string {
  if (Platform.OS === 'web' || !path.startsWith('/')) return path;
  return `${env.siteUrl}${path}`;
}
