import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';

/** Inline avatar size next to a member's name in the admin material lists. */
export const MEMBER_AVATAR = 28;

type Props = {
  name: string | null;
  /** `profiles.avatar_path`; initials when null. */
  avatarPath: string | null;
  /** Lands on the photo only (the initials fallback has none). */
  avatarTestID: string;
  /** The text that names the member (a `Body`); wraps beside the avatar. */
  children: ReactNode;
  /** Avatar size; the inline size by default. */
  size?: number;
};

/** A member's photo (or initials) vertically centred beside the text that names them. */
export function MemberLine({ name, avatarPath, avatarTestID, children, size = MEMBER_AVATAR }: Props) {
  return (
    <View style={styles.row}>
      <Avatar path={avatarPath} name={name} size={size} testID={avatarTestID} />
      <View style={styles.text}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexShrink: 1, minWidth: 0 },
  text: { flexShrink: 1, minWidth: 0 },
});
