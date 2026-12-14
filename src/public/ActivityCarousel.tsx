import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { colors, radius } from '@/theme/tokens';

const INTERVAL_MS = 4000;

/**
 * Small crossfading photo carousel for an activity card. The first render is always photo 1
 * with no timers, so the static web export and the client hydrate to the same markup; the
 * auto-advance starts in an effect and stops while hovered or once the user picks a photo.
 */
export function ActivityCarousel({ photos, label }: { photos: string[]; label: string }) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [picked, setPicked] = useState(false);
  const count = photos.length;
  const running = count > 1 && !hovered && !picked;

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setIndex((i) => (i + 1) % count), INTERVAL_MS);
    return () => clearInterval(id);
  }, [running, count]);

  if (count === 0) return null;
  const current = index % count;

  return (
    <Pressable
      style={styles.frame}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onPressIn={() => setHovered(true)}
      onPressOut={() => setHovered(false)}
      accessible={false}
    >
      {photos.map((uri, i) => (
        <Image
          key={uri}
          source={{ uri }}
          resizeMode="cover"
          accessibilityRole="image"
          accessibilityLabel={count === 1 ? label : t('public.photoOf', { label, n: i + 1, total: count })}
          style={[styles.photo, { opacity: i === current ? 1 : 0 }]}
        />
      ))}
      {count > 1 ? (
        <View style={styles.dots}>
          {photos.map((uri, i) => (
            <Pressable
              key={uri}
              testID="carousel-dot"
              accessibilityRole="button"
              accessibilityLabel={t('public.showPhoto', { n: i + 1 })}
              accessibilityState={{ selected: i === current }}
              hitSlop={8}
              onPress={() => {
                setPicked(true);
                setIndex(i);
              }}
              style={[styles.dot, i === current && styles.dotOn]}
            />
          ))}
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderTopLeftRadius: radius.md,
    borderTopRightRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.tint,
  },
  photo: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  dots: { position: 'absolute', bottom: 10, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.55)' },
  dotOn: { backgroundColor: colors.onPrimary, width: 20 },
});
