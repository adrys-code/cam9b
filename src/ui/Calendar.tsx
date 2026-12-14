import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, Text, View, type ViewProps } from 'react-native';

import { buildMonthGrid, shiftMonth } from '@/events/monthGrid';
import { colors, fonts, radius } from '@/theme/tokens';

import { Button } from './Button';
import { calendarKey, clampDay, dayLabel, isValidDay, monthTitle, parseDay, toLang } from './dateFormat';
import { MonoLabel } from './MonoLabel';

type KeyEvent = { key?: string; nativeEvent?: { key?: string }; preventDefault?: () => void; stopPropagation?: () => void };

// RN's View types have no keyboard events; react-native-web forwards onKeyDown to the DOM.
type KeyProps = { onKeyDown: (e: KeyEvent) => void };

/**
 * Month view for picking one day ('YYYY-MM-DD'): serif month title, round ← → buttons, Monday-first
 * grid, today on paper-raised with a mustard numeral, the selected day in ink. Keyboard on web: arrows,
 * Home/End, PageUp/PageDown move the focus, Enter/space select, Escape closes.
 *
 * With `range` it draws a period instead (DateRangeField): start and end in ink, the days between on
 * mustard, all three marked selected and named in the day's label ("…, inici del període").
 */
export function Calendar({
  value,
  today,
  min,
  max,
  clearable,
  range,
  onSelect,
  onClose,
}: {
  /** The selected day; in range mode only where the calendar opens. */
  value: string;
  /** Today in Madrid; the calendar is only shown after hydration, so it is known. */
  today: string | null;
  min?: string;
  max?: string;
  clearable?: boolean;
  /** Range mode: the period to highlight ('YYYY-MM-DD'; `to` '' while only the start is chosen). */
  range?: { from: string; to: string };
  onSelect: (day: string) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = toLang(i18n.language);
  const [focus, setFocus] = useState(() => clampDay(isValidDay(value) ? value : (today ?? min ?? max ?? '2000-01-01'), min, max));
  const [view, setView] = useState(() => parseDay(focus));
  const focusRef = useRef<ComponentRef<typeof View>>(null);
  // Move the DOM focus only after a keyboard move or when the calendar opens, not on every click.
  const pendingFocus = useRef(true);

  useEffect(() => {
    if (Platform.OS !== 'web' || !pendingFocus.current) return;
    pendingFocus.current = false;
    (focusRef.current as unknown as { focus?: () => void } | null)?.focus?.();
  }, [focus, view]);

  const outside = (day: string) => (!!min && day < min) || (!!max && day > max);
  const select = (day: string) => {
    if (!outside(day)) onSelect(day);
  };

  const goMonth = (delta: number) => {
    const next = shiftMonth(view.year, view.month0, delta);
    setView({ ...next, day: 1 });
  };

  const onGridKey = (e: KeyEvent) => {
    const r = calendarKey(focus, e.key ?? e.nativeEvent?.key ?? '', min, max);
    if (!r) return;
    // On web the focused day button handles Enter/space itself (it is a button): don't select twice.
    if ('select' in r && Platform.OS === 'web') return;
    e.preventDefault?.();
    e.stopPropagation?.();
    if ('focus' in r) {
      pendingFocus.current = true;
      setFocus(r.focus);
      setView(parseDay(r.focus));
    } else if ('select' in r) {
      select(r.select);
    } else {
      onClose();
    }
  };

  const onRootKey = (e: KeyEvent) => {
    if ((e.key ?? e.nativeEvent?.key) === 'Escape') {
      e.preventDefault?.();
      onClose();
    }
  };

  const weekdays = t('events.calendar.weekdays', { returnObjects: true }) as string[];
  const weeks = buildMonthGrid(view.year, view.month0);
  // The roving tab stop: the focused day when it is in this month, else the month's first enabled day.
  const visibleDays = weeks.flat().filter((d): d is string => !!d);
  const tabStop = visibleDays.includes(focus) ? focus : (visibleDays.find((d) => !outside(d)) ?? visibleDays[0]);
  const todayAllowed = !!today && !outside(today);

  return (
    <View style={styles.root} {...({ onKeyDown: onRootKey } satisfies KeyProps as unknown as ViewProps)}>
      <View style={styles.bar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.picker.prevMonth')}
          onPress={() => goMonth(-1)}
          style={(s) => StyleSheet.flatten([styles.arrow, (s as { hovered?: boolean }).hovered && styles.arrowHover])}
        >
          {(s) => <Text style={[styles.arrowText, (s as { hovered?: boolean }).hovered && styles.arrowTextHover]}>←</Text>}
        </Pressable>
        <Text style={styles.title} accessibilityRole="header" accessibilityLiveRegion="polite">
          {monthTitle(view.year, view.month0, lang)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.picker.nextMonth')}
          onPress={() => goMonth(1)}
          style={(s) => StyleSheet.flatten([styles.arrow, (s as { hovered?: boolean }).hovered && styles.arrowHover])}
        >
          {(s) => <Text style={[styles.arrowText, (s as { hovered?: boolean }).hovered && styles.arrowTextHover]}>→</Text>}
        </Pressable>
      </View>

      <View testID="calendar" {...({ onKeyDown: onGridKey } satisfies KeyProps as unknown as ViewProps)}>
        <View style={styles.week}>
          {weekdays.map((d) => (
            <View key={d} style={styles.weekday}>
              <MonoLabel size={11} em={0.1} tone="muted">
                {d}
              </MonoLabel>
            </View>
          ))}
        </View>
        {weeks.map((week, wi) => (
          <View key={wi} style={styles.week}>
            {week.map((day, di) => {
              if (!day) return <View key={`pad-${di}`} style={styles.cell} />;
              const edge = range ? day === range.from || day === range.to : day === value;
              const between = !!range && !!range.from && !!range.to && day > range.from && day < range.to;
              const selected = edge || between;
              const isToday = day === today;
              const disabled = outside(day);
              let label = dayLabel(day, lang);
              if (range && selected) {
                const part =
                  day === range.from && day === range.to
                    ? 'rangeSingle'
                    : day === range.from
                      ? 'rangeStart'
                      : day === range.to
                        ? 'rangeEnd'
                        : 'rangeIn';
                label = `${label}, ${t(`common.picker.${part}`)}`;
              }
              return (
                <Pressable
                  key={day}
                  ref={day === tabStop ? focusRef : undefined}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected, disabled }}
                  disabled={disabled}
                  focusable={day === tabStop}
                  onFocus={() => {
                    if (day !== focus) setFocus(day);
                  }}
                  onPress={() => select(day)}
                  style={(s) => {
                    const st = s as { hovered?: boolean; focused?: boolean };
                    return StyleSheet.flatten([
                      styles.cell,
                      styles.day,
                      isToday && styles.today,
                      between && styles.between,
                      edge && styles.selected,
                      st.hovered && !edge && !disabled && styles.dayHover,
                      st.focused && (between ? styles.focusedOnAccent : styles.focused),
                      disabled && styles.disabled,
                    ]);
                  }}
                >
                  <Text style={[styles.num, isToday && !selected && styles.numToday, edge && styles.numSelected]}>{parseDay(day).day}</Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      <View style={styles.footer}>
        <Button compact variant="outline" label={t('common.picker.today')} disabled={!todayAllowed} onPress={() => today && select(today)} />
        {clearable && value ? <Button compact variant="ghost" label={t('common.picker.clear')} onPress={() => onSelect('')} /> : null}
        <View style={styles.spacer} />
        <Button compact variant="primary" label={t('common.picker.close')} onPress={onClose} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, textAlign: 'center', fontFamily: fonts.serifItalic, fontSize: 28, lineHeight: 32, color: colors.ink },
  arrow: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowHover: { backgroundColor: colors.ink },
  arrowText: { fontSize: 18, color: colors.ink },
  arrowTextHover: { color: colors.paper },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, alignItems: 'center', paddingVertical: 6 },
  cell: { flex: 1, aspectRatio: 1, maxHeight: 48, margin: 1 },
  day: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.control, borderWidth: 1, borderColor: 'transparent' },
  dayHover: { borderColor: colors.ink },
  today: { backgroundColor: colors.paperRaised },
  selected: { backgroundColor: colors.ink, borderColor: colors.ink },
  between: { backgroundColor: colors.mustard, borderColor: colors.mustard },
  focused: { borderColor: colors.mustard, borderWidth: 2 },
  // Days inside a range are mustard already: their focus ring is ink so it stays visible.
  focusedOnAccent: { borderColor: colors.ink, borderWidth: 2 },
  disabled: { opacity: 0.3 },
  num: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.ink },
  numToday: { color: colors.mustardText },
  numSelected: { color: colors.paper },
  footer: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingTop: 4 },
  spacer: { flex: 1 },
});
