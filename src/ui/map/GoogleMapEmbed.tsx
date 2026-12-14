// Native (iOS/Android) stub: no WebView yet, so places stay text + "Ubicació" link there.
// Web: GoogleMapEmbed.web.tsx (Google's keyless iframe embed). Keep both exports identical.
import type { GoogleMapEmbedProps } from './googleEmbed';

export const EMBED_SUPPORTED = false;

export function GoogleMapEmbed(_props: GoogleMapEmbedProps) {
  return null;
}
