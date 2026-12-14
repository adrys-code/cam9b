import { useTranslation } from 'react-i18next';

import { utcToMadridParts } from '@/events/dates';
import { useNow } from '@/lib/useNow';

import { Calendar } from './Calendar';
import { formatDay, toLang } from './dateFormat';
import { PickerPopover, PickerTrigger, usePicker } from './PickerPopover';

type Props = {
  label: string;
  /** 'YYYY-MM-DD', or '' when empty. */
  value: string;
  onChange: (value: string) => void;
  error?: string;
  /** Earliest / latest selectable day ('YYYY-MM-DD'). */
  min?: string;
  max?: string;
  placeholder?: string;
  /** Show "Esborrar" in the calendar (optional fields). */
  clearable?: boolean;
};

/** Date input: shows the day ("dg., 20 de des. 2026") and opens a calendar to pick it. */
export function DateField({ label, value, onChange, error, min, max, placeholder, clearable }: Props) {
  const { t, i18n } = useTranslation();
  const { triggerRef, open, anchor, show, hide } = usePicker();
  const now = useNow();
  const today = now === null ? null : utcToMadridParts(new Date(now).toISOString()).date;

  return (
    <>
      <PickerTrigger
        triggerRef={triggerRef}
        label={label}
        display={formatDay(value, toLang(i18n.language))}
        placeholder={placeholder ?? t('common.picker.chooseDate')}
        error={error}
        glyph="▾"
        onPress={show}
      />
      <PickerPopover open={open} anchor={anchor} onClose={hide}>
        {open ? (
          <Calendar
            value={value}
            today={today}
            min={min}
            max={max}
            clearable={clearable}
            onClose={hide}
            onSelect={(day) => {
              onChange(day);
              hide();
            }}
          />
        ) : null}
      </PickerPopover>
    </>
  );
}
