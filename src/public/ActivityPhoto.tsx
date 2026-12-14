import { Image, StyleSheet, View } from 'react-native';

import { colors, radius } from '@/theme/tokens';

/** One static photo at the top of an activity card. */
export function ActivityPhoto({ photo, label }: { photo: string; label: string }) {
  return (
    <View style={styles.frame}>
      <Image source={{ uri: photo }} accessibilityLabel={label} resizeMode="cover" style={styles.photo} />
    </View>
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
  photo: { width: '100%', height: '100%' },
});
