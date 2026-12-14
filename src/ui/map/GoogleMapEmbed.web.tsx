// Read-only map: Google's free embed in an <iframe> (no API key). The iframe is created only after
// hydration so the static HTML and the first client render are the same placeholder box.
import { createElement } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useHydrated } from '@/public/useWide';
import { colors, radius } from '@/theme/tokens';

import { googleEmbedUrl, type GoogleMapEmbedProps } from './googleEmbed';

export const EMBED_SUPPORTED = true;

export function GoogleMapEmbed({ target, zoom, height = 280, title, bordered = false }: GoogleMapEmbedProps) {
  const { i18n } = useTranslation();
  const hydrated = useHydrated();
  const src = target ? googleEmbedUrl(target, { zoom, lang: i18n.language }) : null;
  if (!src) return null;
  return (
    <View style={[styles.box, bordered && styles.bordered, { height }]}>
      {hydrated
        ? createElement('iframe', {
            src,
            title,
            loading: 'lazy',
            referrerPolicy: 'no-referrer-when-downgrade',
            allowFullScreen: true,
            style: { border: 0, width: '100%', height: '100%', display: 'block', borderRadius: radius.media },
          })
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: '100%', borderRadius: radius.media, overflow: 'hidden', backgroundColor: colors.placeholder },
  bordered: { borderWidth: 1, borderColor: colors.ink },
});
