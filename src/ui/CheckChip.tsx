import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, tracking } from '@/theme/tokens';

/**
 * Selectable pill with the design's square check (multi-select lists such as "Què cal portar").
 * Unchecked: ink outline, empty 14px square. Checked: ink fill, paper square with a tick.
 * `onRemove` makes it a removable chip instead (custom items): checked look, "×", a button.
 */
export function CheckChip({
  label,
  checked = false,
  onPress,
  onRemove,
  removeLabel,
}: {
  label: string;
  checked?: boolean;
  onPress?: () => void;
  onRemove?: () => void;
  /** Accessible name of the remove button (e.g. "Treu Mapa"). */
  removeLabel?: string;
}) {
  const removable = !!onRemove;
  const on = checked || removable;
  return (
    <Pressable
      accessibilityRole={removable ? 'button' : 'checkbox'}
      accessibilityLabel={removable ? (removeLabel ?? label) : label}
      accessibilityState={removable ? undefined : { checked }}
      onPress={removable ? onRemove : onPress}
      style={on ? [styles.chip, styles.chipOn] : styles.chip}
    >
      {removable ? null : (
        <View style={on ? [styles.box, styles.boxOn] : styles.box}>{checked ? <Text style={styles.tick}>✓</Text> : null}</View>
      )}
      <Text style={on ? [styles.label, styles.labelOn] : styles.label}>{label}</Text>
      {removable ? (
        <Text style={[styles.label, styles.labelOn]} aria-hidden>
          ×
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 40,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: 'transparent',
    maxWidth: '100%',
  },
  chipOn: { backgroundColor: colors.ink },
  box: { width: 14, height: 14, borderWidth: 1.5, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  boxOn: { borderColor: colors.paper },
  tick: { fontSize: 10, lineHeight: 12, color: colors.paper },
  label: { flexShrink: 1, fontFamily: fonts.mono, fontSize: 12, letterSpacing: tracking(12, 0.1), textTransform: 'uppercase', color: colors.ink },
  labelOn: { color: colors.paper },
});
