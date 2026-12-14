import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { buildMonthGrid, shiftMonth } from '@/events/monthGrid';
import { colors, fonts, radius, space, tracking } from '@/theme/tokens';
import { dayLabel, monthTitle, parseDay, toLang, type Lang } from '@/ui/dateFormat';
import { Chip } from '@/ui/Chip';
import { MonoLabel } from '@/ui/MonoLabel';
import { Body, Notice } from '@/ui/Text';

import { dayLoads, isLate, pastLoads, pastOn, reservationsOn, returnedEnd } from './calendar';
import { MemberLine } from './MemberLine';
import type { GearReservation } from './types';

const LOCALES: Record<Lang, string> = { ca: 'ca-ES', es: 'es-ES' };
const shortFormat = { day: 'numeric', month: 'short', timeZone: 'UTC' } as const;
const short = { ca: new Intl.DateTimeFormat(LOCALES.ca, shortFormat), es: new Intl.DateTimeFormat(LOCALES.es, shortFormat) };
const utc = (day: string) => new Date(`${day}T00:00:00Z`);

/** "20 de des." / "20 dic". */
const shortDay = (day: string, lang: Lang) => short[lang].format(utc(day));

/** "22–24 de des." / "22–24 dic" (a fallback where Intl has no formatRange). */
function shortRange(from: string, to: string, lang: Lang): string {
  const f = short[lang] as Intl.DateTimeFormat & { formatRange?: (a: Date, b: Date) => string };
  return typeof f.formatRange === 'function' ? f.formatRange(utc(from), utc(to)) : `${shortDay(from, lang)} – ${shortDay(to, lang)}`;
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type Props = {
  /** Open (reserved / picked-up) reservations. */
  reservations: GearReservation[];
  /** Today's Madrid date (YYYY-MM-DD); the page renders the calendar only once it is known. */
  today: string;
  /** Returned reservations around the month on screen, shown muted apart from the open ones. */
  past?: GearReservation[];
  /** Called with the month shown after each ← / → (to fetch its returned reservations). */
  onMonthChange?: (month: { year: number; month0: number }) => void;
};

const NO_PAST: GearReservation[] = [];

/**
 * Admin month view of the material out or reserved: each day shows the units held that day (in the
 * error tone when some are overdue); pressing a day lists its reservations below. Today by default.
 */
export function MaterialCalendar({ reservations, today, past = NO_PAST, onMonthChange }: Props) {
  const { t, i18n } = useTranslation();
  const lang = toLang(i18n.language);
  const [selected, setSelected] = useState(today);
  const [view, setView] = useState(() => {
    const { year, month0 } = parseDay(today);
    return { year, month0 };
  });

  const weekdays = t('events.calendar.weekdays', { returnObjects: true }) as string[];
  const weeks = buildMonthGrid(view.year, view.month0);
  const days = weeks.flat().filter((d): d is string => !!d);
  const loads = dayLoads(reservations, days, today);
  const pastUnits = pastLoads(past, days);
  const onDay = reservationsOn(reservations, selected, today);
  const pastOnDay = pastOn(past, selected);
  const goMonth = (delta: number) => {
    const next = shiftMonth(view.year, view.month0, delta);
    setView(next);
    onMonthChange?.(next);
  };

  return (
    <View style={styles.root} testID="material-calendar">
      <View style={styles.bar}>
        <MonthArrow label={t('common.picker.prevMonth')} glyph="←" onPress={() => goMonth(-1)} />
        <Text style={styles.title} accessibilityRole="header" accessibilityLiveRegion="polite">
          {monthTitle(view.year, view.month0, lang)}
        </Text>
        <MonthArrow label={t('common.picker.nextMonth')} glyph="→" onPress={() => goMonth(1)} />
      </View>

      <View>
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
              const load = loads.get(day);
              const isSelected = day === selected;
              const isToday = day === today;
              const late = !!load && load.overdueUnits > 0;
              const date = dayLabel(day, lang);
              const returned = pastUnits.get(day);
              const openLabel = !load
                ? date
                : late
                  ? t('material.admin.calendar.dayLabelLate', { date, count: load.units, late: load.overdueUnits })
                  : t('material.admin.calendar.dayLabel', { date, count: load.units });
              const label = returned
                ? `${openLabel}${load ? '; ' : ': '}${t('material.admin.calendar.pastUnits', { count: returned })}`
                : openLabel;
              return (
                <Pressable
                  key={day}
                  testID={`material-day-${day}`}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => setSelected(day)}
                  style={(s) =>
                    StyleSheet.flatten([
                      styles.cell,
                      styles.day,
                      isToday && styles.today,
                      isSelected && styles.selected,
                      (s as { hovered?: boolean }).hovered && !isSelected && styles.dayHover,
                      (s as { focused?: boolean }).focused && styles.focused,
                    ])
                  }
                >
                  <Text style={[styles.num, isToday && styles.numToday, isSelected && styles.numSelected]}>
                    {parseDay(day).day}
                  </Text>
                  {load ? (
                    <Text
                      testID={`material-day-count-${day}`}
                      style={[styles.count, isSelected && styles.countSelected, late && styles.countLate]}
                    >
                      {t('material.admin.calendar.dayUnits', { count: load.units })}
                    </Text>
                  ) : returned ? (
                    <Text
                      testID={`material-day-past-${day}`}
                      style={[styles.count, styles.countPast, isSelected && styles.countSelected]}
                    >
                      {t('material.admin.calendar.dayUnits', { count: returned })}
                    </Text>
                  ) : (
                    <Text style={styles.count}> </Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      <View style={styles.dayList} testID="material-day-list">
        <Body style={styles.dayTitle} accessibilityRole="header">
          {capitalize(dayLabel(selected, lang))}
        </Body>
        {onDay.length === 0 && pastOnDay.length === 0 ? <Body style={styles.sub}>{t('material.admin.calendar.none')}</Body> : null}
        {onDay.map((r) => {
          const params = { name: r.member_name ?? '—', item: r.item_name, qty: r.qty };
          return (
            <View key={r.id} testID={`material-day-line-${r.id}`} style={styles.line}>
              <MemberLine name={r.member_name} avatarPath={r.member_avatar_path} avatarTestID={`avatar-day-${r.id}`}>
                <Body>
                  {r.status === 'picked_up'
                    ? t('material.admin.calendar.holdingLine', { ...params, to: shortDay(r.return_date, lang) })
                    : t('material.admin.calendar.reservedLine', { ...params, range: shortRange(r.pickup_date, r.return_date, lang) })}
                </Body>
              </MemberLine>
              {isLate(r, today) ? (
                <Notice tone="error" style={styles.late}>
                  {t('material.admin.holders.overdue')}
                </Notice>
              ) : null}
            </View>
          );
        })}
        {pastOnDay.map((r) => (
          <View key={r.id} testID={`material-day-past-line-${r.id}`} style={styles.line}>
            <MemberLine name={r.member_name} avatarPath={r.member_avatar_path} avatarTestID={`avatar-day-${r.id}`}>
              <Body style={styles.sub}>
                {t('material.admin.calendar.returnedLine', {
                  name: r.member_name ?? '—',
                  item: r.item_name,
                  qty: r.qty,
                  day: shortDay(returnedEnd(r), lang),
                })}
              </Body>
            </MemberLine>
            <Chip label={t('material.admin.status.returned')} />
          </View>
        ))}
      </View>
    </View>
  );
}

function MonthArrow({ label, glyph, onPress }: { label: string; glyph: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={(s) => StyleSheet.flatten([styles.arrow, (s as { hovered?: boolean }).hovered && styles.arrowHover])}
    >
      {(s) => <Text style={[styles.arrowText, (s as { hovered?: boolean }).hovered && styles.arrowTextHover]}>{glyph}</Text>}
    </Pressable>
  );
}

// Same look as the date picker's Calendar (src/ui/Calendar.tsx), with a units line under each numeral.
const styles = StyleSheet.create({
  root: { gap: space.sm },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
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
  cell: { flex: 1, minWidth: 0, minHeight: 48, margin: 1 },
  day: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 4,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  dayHover: { borderColor: colors.ink },
  today: { backgroundColor: colors.paperRaised },
  selected: { backgroundColor: colors.ink, borderColor: colors.ink },
  focused: { borderColor: colors.mustard, borderWidth: 2 },
  num: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.ink },
  numToday: { color: colors.mustardText },
  numSelected: { color: colors.paper },
  count: {
    fontFamily: fonts.monoMedium,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: tracking(10, 0.04),
    color: colors.muted,
    paddingHorizontal: 4,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  countSelected: { color: colors.paper },
  countLate: { backgroundColor: colors.danger, color: colors.paper },
  // Gear that was out and came back: a dashed hairline pill, so it reads as history, not load.
  countPast: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.muted },
  dayList: { gap: space.xs, borderTopWidth: 1, borderTopColor: colors.hairline, paddingTop: space.sm },
  dayTitle: { fontFamily: fonts.bodySemiBold },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.sm, rowGap: space.xs },
  late: { fontFamily: fonts.bodySemiBold },
  sub: { color: colors.sub },
});
