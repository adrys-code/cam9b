import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { utcToMadridParts } from '@/events/dates';
import { useNow } from '@/lib/useNow';

import { Calendar } from './Calendar';
import { formatRange, toLang } from './dateFormat';
import { MonoLabel } from './MonoLabel';
import { PickerPopover, PickerTrigger, usePicker } from './PickerPopover';

/** Both days are 'YYYY-MM-DD', or '' when empty. */
export type DateRange = { from: string; to: string };

type Props = {
  label: string;
  value: DateRange;
  onChange: (value: DateRange) => void;
  error?: string;
  /** Earliest / latest selectable day ('YYYY-MM-DD'). */
  min?: string;
  max?: string;
  placeholder?: string;
};

/**
 * A period in one field: shows "dv., 25 de des. – dg., 27 de des. 2026" and opens one calendar where the
 * first click is the start and the second the end (a click before the start moves the start instead;
 * the same day twice is a one-day period). The second click closes it and calls onChange; closing
 * after only one click keeps the previous period.
 */
export function DateRangeField({ label, value, onChange, error, min, max, placeholder }: Props) {
  const { t, i18n } = useTranslation();
  const { triggerRef, open, anchor, show, hide } = usePicker();
  const now = useNow();
  const today = now === null ? null : utcToMadridParts(new Date(now).toISOString()).date;
  // The start picked by the first click, until the second click sets the end.
  const [draft, setDraft] = useState<string | null>(null);

  const openPicker = () => {
    setDraft(null);
    show();
  };

  const pick = (day: string) => {
    if (draft === null || day < draft) {
      setDraft(day);
      return;
    }
    onChange({ from: draft, to: day });
    setDraft(null);
    hide();
  };

  const shown = draft === null ? value : { from: draft, to: '' };

  return (
    <>
      <PickerTrigger
        triggerRef={triggerRef}
        label={label}
        display={formatRange(value.from, value.to, toLang(i18n.language))}
        placeholder={placeholder ?? t('common.picker.chooseDates')}
        error={error}
        glyph="▾"
        onPress={openPicker}
      />
      <PickerPopover open={open} anchor={anchor} onClose={hide}>
        {open ? (
          <View style={styles.body}>
            <View accessibilityLiveRegion="polite">
              <MonoLabel size={12} em={0.12} tone="muted">
                {t(draft === null ? 'common.picker.pickStart' : 'common.picker.pickEnd')}
              </MonoLabel>
            </View>
            <Calendar
              value={draft ?? value.from}
              range={shown}
              today={today}
              min={min}
              max={max}
              onClose={hide}
              onSelect={pick}
            />
          </View>
        ) : null}
      </PickerPopover>
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12 },
});
