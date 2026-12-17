import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { colors, radius } from '@/theme/tokens';

/** Until the photo has loaded (and for one whose size is unknown): 3:2, like most camera photos. */
const DEFAULT_ASPECT = 3 / 2;
/** A tall poster is shown no taller than 4:5, a panorama no wider than 2:1 (cropped to fill). */
const MIN_ASPECT = 4 / 5;
const MAX_ASPECT = 2;

export function clampAspect(width: number | undefined, height: number | undefined): number {
  if (!width || !height) return DEFAULT_ASPECT;
  return Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, width / height));
}

/**
 * The event's photo in the page body (and as the preview in the form): the column's full width,
 * at the photo's own proportions within 4:5–2:1, rounded like every photo (`radius.media`).
 * Render it only when there is a photo: it has no empty state.
 */
export function EventPhoto({ uri, alt, testID = 'event-photo' }: { uri: string; alt: string; testID?: string }) {
  const [aspect, setAspect] = useState(DEFAULT_ASPECT);
  // A photo that cannot be loaded (expired link, deleted file) leaves no empty box behind; a new
  // uri (another photo picked in the form) gets its own try.
  const [failedUri, setFailedUri] = useState<string | null>(null);
  if (failedUri === uri) return null;
  return (
    <View testID={testID} style={{ ...styles.box, aspectRatio: aspect }}>
      <Image
        source={{ uri }}
        style={StyleSheet.absoluteFill}
        resizeMode="cover"
        accessible
        accessibilityRole="image"
        accessibilityLabel={alt}
        alt={alt}
        accessibilityIgnoresInvertColors
        onError={() => setFailedUri(uri)}
        onLoad={(e) => {
          const source = e.nativeEvent?.source;
          setAspect(clampAspect(source?.width, source?.height));
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: '100%', borderRadius: radius.media, overflow: 'hidden', backgroundColor: colors.placeholder },
});
