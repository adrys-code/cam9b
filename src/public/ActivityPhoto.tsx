import { Image, StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/theme/tokens';

/** One static, tall (3:4) activity photo with its big condensed number in the corner. */
export function ActivityPhoto({ photo, label, number }: { photo: string; label: string; number?: string }) {
  return (
    <View style={styles.frame}>
      <Image source={{ uri: photo }} accessibilityLabel={label} resizeMode="cover" style={styles.photo} />
      {number ? (
        <Text style={styles.number} aria-hidden>
          {number}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', aspectRatio: 3 / 4, overflow: 'hidden', backgroundColor: colors.ink2 },
  photo: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  number: { position: 'absolute', bottom: 14, right: 16, fontFamily: fonts.display, fontSize: 72, lineHeight: 62, color: colors.paper, opacity: 0.95 },
});
