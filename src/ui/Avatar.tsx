import { Image, StyleSheet, Text, View } from 'react-native';

import { avatarUrl, initialsFor } from '@/profile/avatarUrl';
import { colors, fonts, radius, tracking } from '@/theme/tokens';

type Props = {
  /** `profiles.avatar_path` in the `avatars` bucket. */
  path: string | null;
  name?: string | null;
  email?: string | null;
  size?: number;
  testID?: string;
};

/** Round profile photo, or up to two initials on ink when there is none. Decorative: the name is shown next to it. */
export function Avatar({ path, name, email, size = 44, testID }: Props) {
  const url = avatarUrl(path);
  const box = { width: size, height: size };
  return (
    <View style={[styles.circle, box]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {url ? (
        <Image testID={testID} source={{ uri: url }} style={box} resizeMode="cover" accessibilityIgnoresInvertColors />
      ) : (
        <Text style={[styles.initials, { fontSize: Math.round(size * 0.32), letterSpacing: tracking(Math.round(size * 0.32), 0.06) }]}>
          {initialsFor(name, email) || '?'}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { borderRadius: radius.pill, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  initials: { fontFamily: fonts.monoMedium, color: colors.paper, textTransform: 'uppercase' },
});
