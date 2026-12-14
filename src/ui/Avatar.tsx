import { Image, StyleSheet, Text, View } from 'react-native';

import { avatarUrl, initialsFor } from '@/profile/avatarUrl';
import { colors, fonts, radius, tracking } from '@/theme/tokens';

type Props = {
  /** `profiles.avatar_path` in the `avatars` bucket. */
  path: string | null;
  name?: string | null;
  email?: string | null;
  size?: number;
  /** Colour of a 3 px ring around the circle, e.g. the card surface when it overlaps a band. */
  ring?: string;
  testID?: string;
};

/** Round profile photo, or up to two initials on ink when there is none. Decorative: the name is shown next to it. */
export function Avatar({ path, name, email, size = 44, ring, testID }: Props) {
  const url = avatarUrl(path);
  const border = ring ? RING : 0;
  const inner = size - 2 * border;
  const fontSize = Math.round(inner * 0.32);
  return (
    <View
      style={[styles.circle, { width: size, height: size }, ring ? { borderWidth: border, borderColor: ring } : null]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {url ? (
        <Image testID={testID} source={{ uri: url }} style={{ width: inner, height: inner }} resizeMode="cover" accessibilityIgnoresInvertColors />
      ) : (
        <Text style={[styles.initials, { fontSize, letterSpacing: tracking(fontSize, 0.06) }]}>{initialsFor(name, email) || '?'}</Text>
      )}
    </View>
  );
}

const RING = 3;

const styles = StyleSheet.create({
  circle: { borderRadius: radius.pill, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  initials: { fontFamily: fonts.monoMedium, color: colors.paper, textTransform: 'uppercase' },
});
