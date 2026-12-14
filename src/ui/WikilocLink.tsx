import { Image, Linking, Pressable, StyleSheet, Text } from 'react-native';

import { colors, fonts, radius } from '@/theme/tokens';

/**
 * Link to an outing's Wikiloc track with Wikiloc's own round mark (their site icon, see
 * assets/brands/README.md) before the text label. Nominative use only: the mark identifies where
 * the link goes; the rest of the page keeps the club's look. Screen readers hear the label.
 * `filled` is the ink button (the Wikiloc card), otherwise the outlined secondary button.
 */
export function WikilocLink({ url, label, filled = false }: { url: string; label: string; filled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={() => Linking.openURL(url)}
      // react-native-web renders href on a Pressable as a real <a>.
      {...({ href: url, hrefAttrs: { target: '_blank', rel: 'noopener' } } as object)}
      style={[styles.button, filled && styles.filled]}
    >
      <Image
        testID="wikiloc-logo"
        source={require('../../assets/brands/wikiloc.png')}
        aria-hidden
        accessibilityIgnoresInvertColors
        resizeMode="contain"
        style={styles.logo}
      />
      {/* A no-break space keeps a trailing arrow on the last word's line on narrow screens. */}
      <Text style={[styles.label, filled && styles.labelFilled]}>{label.replace(/ (→)$/, '\u00A0$1')}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radius.control,
    paddingVertical: 11,
    paddingHorizontal: 18,
    flexShrink: 1,
  },
  filled: { backgroundColor: colors.ink },
  // The site icon is a round mark on a white square: clip it to the circle so it sits cleanly on ink.
  logo: { width: 22, height: 22, borderRadius: 11, overflow: 'hidden' },
  label: { fontFamily: fonts.monoMedium, fontSize: 13, letterSpacing: 1.3, textTransform: 'uppercase', color: colors.ink, flexShrink: 1 },
  labelFilled: { color: colors.paper },
});
