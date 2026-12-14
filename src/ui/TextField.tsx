import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { colors, fonts, radius, tracking } from '@/theme/tokens';

type Props = TextInputProps & { label: string; error?: string };

/** Mono uppercase label over a paper-raised input with a 1px ink border (2px radius). */
export function TextField({ label, error, style, ...rest }: Props) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        style={[styles.input, !!error && styles.inputError, style]}
        {...rest}
      />
      {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
    </View>
  );
}

export const fieldLabel = {
  fontFamily: fonts.mono,
  fontSize: 11,
  lineHeight: 16,
  letterSpacing: tracking(11, 0.14),
  textTransform: 'uppercase',
  color: colors.ink,
} as const;

/** The input box (also used by DateField/TimeField triggers). */
export const fieldInput = {
  minHeight: 50,
  borderWidth: 1,
  borderColor: colors.ink,
  borderRadius: radius.control,
  paddingHorizontal: 12,
  paddingVertical: 12,
  backgroundColor: colors.paperRaised,
  fontFamily: fonts.body,
  fontSize: 16,
  color: colors.ink,
} as const;
export const fieldInputError = { borderColor: colors.danger, borderWidth: 2 } as const;
export const fieldError = { fontFamily: fonts.body, fontSize: 13, color: colors.danger } as const;

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  label: fieldLabel,
  input: fieldInput,
  inputError: fieldInputError,
  error: fieldError,
});
