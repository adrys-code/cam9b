import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View, type ViewProps } from 'react-native';

import { colors, fonts, radius } from '@/theme/tokens';

import { Button } from './Button';
import { MonoLabel } from './MonoLabel';
import { PickerPopover, PickerTrigger, usePicker } from './PickerPopover';

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const pad = (n: number) => String(n).padStart(2, '0');
const HOURS = Array.from({ length: 24 }, (_, i) => pad(i));
const MINUTES = ['00', '15', '30', '45'];

type Props = {
  label: string;
  /** 'HH:MM' (24 h), or '' when empty. */
  value: string;
  onChange: (value: string) => void;
  error?: string;
  placeholder?: string;
  clearable?: boolean;
};

type KeyEvent = { key?: string; nativeEvent?: { key?: string }; preventDefault?: () => void };
const keyProps = (onKeyDown: (e: KeyEvent) => void) => ({ onKeyDown }) as unknown as ViewProps;

/**
 * Time input: opens a quick picker, hour (00–23) then minute in quarter-hour steps (00, 15, 30, 45). Picking the hour keeps
 * the current minute (even an off-step one like 08:07); picking the minute closes the picker.
 */
export function TimeField({ label, value, onChange, error, placeholder, clearable }: Props) {
  const { t } = useTranslation();
  const { triggerRef, open, anchor, show, hide } = usePicker();
  const match = TIME.exec(value);
  const hour = match?.[1] ?? null;
  const minute = match?.[2] ?? null;

  return (
    <>
      <PickerTrigger
        triggerRef={triggerRef}
        label={label}
        display={match ? value : ''}
        placeholder={placeholder ?? t('common.picker.chooseTime')}
        error={error}
        glyph="▾"
        onPress={show}
      />
      <PickerPopover open={open} anchor={anchor} onClose={hide} estimatedHeight={380}>
        {open ? (
          <View
            style={styles.root}
            {...keyProps((e) => {
              if ((e.key ?? e.nativeEvent?.key) === 'Escape') {
                e.preventDefault?.();
                hide();
              }
            })}
          >
            <MonoLabel size={11} tone="muted">
              {t('common.picker.hours')}
            </MonoLabel>
            <View style={styles.grid}>
              {HOURS.map((h) => (
                <Option key={h} label={h} a11y={`${h} h`} selected={h === hour} onPress={() => onChange(`${h}:${minute ?? '00'}`)} />
              ))}
            </View>
            <MonoLabel size={11} tone="muted">
              {t('common.picker.minutes')}
            </MonoLabel>
            <View style={styles.grid}>
              {MINUTES.map((m) => (
                <Option
                  key={m}
                  label={`:${m}`}
                  a11y={`${m} min`}
                  selected={m === minute}
                  onPress={() => {
                    onChange(`${hour ?? '00'}:${m}`);
                    hide();
                  }}
                />
              ))}
            </View>
            <View style={styles.footer}>
              {clearable && value ? (
                <Button
                  compact
                  variant="ghost"
                  label={t('common.picker.clear')}
                  onPress={() => {
                    onChange('');
                    hide();
                  }}
                />
              ) : null}
              <View style={styles.spacer} />
              <Button compact variant="primary" label={t('common.picker.close')} onPress={hide} />
            </View>
          </View>
        ) : null}
      </PickerPopover>
    </>
  );
}

function Option({ label, a11y, selected, onPress }: { label: string; a11y: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={(s) => {
        const st = s as { hovered?: boolean; focused?: boolean };
        return StyleSheet.flatten([
          styles.option,
          selected && styles.selected,
          st.hovered && !selected && styles.optionHover,
          st.focused && styles.focused,
        ]);
      }}
    >
      <Text style={[styles.optionText, selected && styles.optionTextSelected]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { gap: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  option: {
    flexBasis: '15%',
    flexGrow: 1,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  optionHover: { borderColor: colors.ink },
  selected: { backgroundColor: colors.ink, borderColor: colors.ink },
  focused: { borderColor: colors.mustard, borderWidth: 2 },
  optionText: { fontFamily: fonts.mono, fontSize: 14, color: colors.ink },
  optionTextSelected: { color: colors.paper },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 4 },
  spacer: { flex: 1 },
});
