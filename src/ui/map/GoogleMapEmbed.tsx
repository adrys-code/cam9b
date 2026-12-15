// Native read-only map: the web's keyless Google iframe (GoogleMapEmbed.web.tsx) becomes the native
// map (MapView.tsx, react-native-maps) with the same pins. A route shows its two ends (no driving
// line: that needs the paid Directions API); a place known only by its text shows no map (no
// geocoding on render). Keep both exports identical.
import { StyleSheet, View } from 'react-native';

import { colors, radius } from '@/theme/tokens';

import type { GoogleMapEmbedProps } from './googleEmbed';
import { MAP_SUPPORTED, MapView } from './MapView';

export const EMBED_SUPPORTED = MAP_SUPPORTED;

export function GoogleMapEmbed({ target, zoom, height = 280, title, bordered = false }: GoogleMapEmbedProps) {
  if (!EMBED_SUPPORTED || !target || 'query' in target) return null;
  const single = 'pin' in target;
  return (
    <View testID="map-embed" style={[styles.box, bordered && styles.bordered, { height }]}>
      <MapView pins={single ? [target.pin] : [target.from, target.to]} maxZoom={single ? (zoom ?? 15) : undefined} style={{ height: '100%' }} accessibilityLabel={title} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: '100%', borderRadius: radius.media, overflow: 'hidden', backgroundColor: colors.placeholder },
  bordered: { borderWidth: 1, borderColor: colors.ink },
});
