import type { TextStyle, ViewStyle } from 'react-native';

import { colors, fonts, radius, space, tracking } from '@/theme/tokens';

/**
 * Frame of the small LinkedIn-style cards (`MemberCard`, `AdminItemCard`): raised paper, 1 px hairline,
 * `radius.card` and `overflow: 'hidden'` so a band or photo on top follows the rounded corners.
 * A plain object (not a StyleSheet array) so it can go straight to a `<Link asChild>` child.
 */
export const smallCardStyle: ViewStyle = {
  flex: 1,
  backgroundColor: colors.surface,
  borderColor: colors.hairline,
  borderWidth: 1,
  borderRadius: radius.card,
  overflow: 'hidden',
  alignItems: 'stretch',
};

/** Footer holding the card's pill, pushed to the bottom so pills line up across a row. */
export const smallCardFooterStyle: ViewStyle = { marginTop: 'auto', padding: space.md };

/** Text look of an outline pill drawn as plain text (when the whole card is the link). */
export const smallCardPillText: TextStyle = {
  textAlign: 'center',
  fontFamily: fonts.monoMedium,
  fontSize: 12,
  lineHeight: 16,
  letterSpacing: tracking(12, 0.12),
  textTransform: 'uppercase',
  color: colors.ink,
  borderWidth: 1,
  borderColor: colors.ink,
  borderRadius: radius.pill,
  paddingVertical: space.sm,
  overflow: 'hidden',
};
