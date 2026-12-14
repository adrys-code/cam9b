import { ActivityIndicator, Pressable, StyleSheet, Text, type PressableProps } from 'react-native';

import { colors, fonts, radius, space, tracking } from '@/theme/tokens';

/**
 * primary = ink fill (default action) · accent = mustard fill (the one CTA per view)
 * outline = ink border on paper · outlineLight = paper border on ink · paper = paper fill on ink/photos
 * ghost = text only · danger = destructive. `ink` and `mustard` are aliases of primary and accent.
 */
export type ButtonVariant = 'primary' | 'accent' | 'outline' | 'outlineLight' | 'paper' | 'ghost' | 'danger' | 'ink' | 'mustard';

type Look = { bg: string; fg: string; border: string; hoverBg: string; hoverFg: string };

export const buttonLooks: Record<ButtonVariant, Look> = {
  primary: { bg: colors.ink, fg: colors.paper, border: colors.ink, hoverBg: colors.mustard, hoverFg: colors.ink },
  accent: { bg: colors.mustard, fg: colors.ink, border: colors.mustard, hoverBg: colors.ink, hoverFg: colors.paper },
  outline: { bg: 'transparent', fg: colors.ink, border: colors.ink, hoverBg: colors.ink, hoverFg: colors.paper },
  outlineLight: { bg: 'transparent', fg: colors.paper, border: colors.paper, hoverBg: colors.paper, hoverFg: colors.ink },
  paper: { bg: colors.paper, fg: colors.ink, border: colors.paper, hoverBg: colors.mustard, hoverFg: colors.ink },
  ghost: { bg: 'transparent', fg: colors.ink, border: 'transparent', hoverBg: 'transparent', hoverFg: colors.mustardText },
  danger: { bg: colors.danger, fg: '#ffffff', border: colors.danger, hoverBg: colors.ink, hoverFg: colors.paper },
  ink: { bg: colors.ink, fg: colors.paper, border: colors.ink, hoverBg: colors.mustard, hoverFg: colors.ink },
  mustard: { bg: colors.mustard, fg: colors.ink, border: colors.mustard, hoverBg: colors.ink, hoverFg: colors.paper },
};

type Props = Omit<PressableProps, 'children'> & {
  label: string;
  variant?: ButtonVariant;
  loading?: boolean;
  /** Smaller padding, for rows and the header. */
  compact?: boolean;
  /** Rounded pill shape (compact height), for the action at the foot of a small card. */
  pill?: boolean;
};

export function Button({ label, variant = 'primary', loading, disabled, compact, pill, style, ...rest }: Props) {
  const v = buttonLooks[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      disabled={disabled || loading}
      style={(state) => {
        const hovered = (state as { hovered?: boolean }).hovered && !disabled && !loading;
        return [
          buttonStyles.base,
          (compact || pill) && buttonStyles.compact,
          pill && buttonStyles.pill,
          { backgroundColor: hovered ? v.hoverBg : v.bg, borderColor: hovered && variant !== 'ghost' ? v.hoverBg : v.border },
          (disabled || loading) && buttonStyles.disabled,
          state.pressed && buttonStyles.pressed,
          typeof style === 'function' ? style(state) : style,
        ];
      }}
      {...rest}
    >
      {(state) => {
        const hovered = (state as { hovered?: boolean }).hovered && !disabled && !loading;
        return loading ? (
          <ActivityIndicator color={v.fg} />
        ) : (
          <Text style={[buttonStyles.label, (compact || pill) && buttonStyles.labelCompact, { color: hovered ? v.hoverFg : v.fg }]}>{label}</Text>
        );
      }}
    </Pressable>
  );
}

export const buttonStyles = StyleSheet.create({
  base: {
    minHeight: 48,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compact: { minHeight: 40, paddingHorizontal: 18, paddingVertical: 10 },
  pill: { borderRadius: radius.pill, paddingHorizontal: space.md },
  label: {
    fontFamily: fonts.monoMedium,
    fontSize: 13,
    letterSpacing: tracking(13, 0.1),
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  labelCompact: { fontSize: 12, letterSpacing: tracking(12, 0.12) },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.85 },
});
