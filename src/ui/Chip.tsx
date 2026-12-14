import { Text, type TextStyle } from 'react-native';

import { colors, fonts, radius, tracking } from '@/theme/tokens';

/**
 * ink = sortida · mustard = esdeveniment · outline = reunió · outlineLight / mustardOutline on ink.
 * success = a done status (fee paid); pair it with mustard for the pending one.
 */
export type ChipKind = 'ink' | 'mustard' | 'outline' | 'outlineLight' | 'mustardOutline' | 'success';

const look: Record<ChipKind, { bg: string; fg: string; border: string }> = {
  ink: { bg: colors.ink, fg: colors.paper, border: colors.ink },
  mustard: { bg: colors.mustard, fg: colors.ink, border: colors.ink },
  outline: { bg: 'transparent', fg: colors.ink, border: colors.ink },
  outlineLight: { bg: 'transparent', fg: colors.paper, border: colors.paper },
  mustardOutline: { bg: 'transparent', fg: colors.mustardLight, border: colors.mustard },
  success: { bg: colors.success, fg: colors.paper, border: colors.success },
};

export function chipStyle(kind: ChipKind, size: 'sm' | 'md' = 'sm'): TextStyle {
  const l = look[kind];
  const fontSize = size === 'sm' ? 10 : 11;
  return {
    alignSelf: 'flex-start',
    fontFamily: fonts.mono,
    fontSize,
    lineHeight: Math.round(fontSize * 1.4),
    letterSpacing: tracking(fontSize, 0.12),
    textTransform: 'uppercase',
    paddingHorizontal: size === 'sm' ? 10 : 12,
    paddingVertical: size === 'sm' ? 5 : 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: l.border,
    backgroundColor: l.bg,
    color: l.fg,
    overflow: 'hidden',
  };
}

/** Pill tag: event kind, status, discipline. */
export function Chip({
  label,
  kind = 'outline',
  size = 'sm',
  testID,
  accessibilityLabel,
}: {
  label: string;
  kind?: ChipKind;
  size?: 'sm' | 'md';
  testID?: string;
  /** The full wording when `label` is a short form (narrow cards). */
  accessibilityLabel?: string;
}) {
  return (
    <Text testID={testID} accessibilityLabel={accessibilityLabel} style={chipStyle(kind, size)}>
      {label}
    </Text>
  );
}
