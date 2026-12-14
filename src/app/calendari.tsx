import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { listEvents, listPast, listUpcoming } from '@/events/api';
import { madridToUtc, utcToMadridParts } from '@/events/dates';
import { EventCard } from '@/events/EventCard';
import { buildMonthGrid, monthStart, shiftMonth } from '@/events/monthGrid';
import { isOuting, type EventRow, type EventType } from '@/events/types';
import { useLoader } from '@/lib/useLoader';
import { useNow } from '@/lib/useNow';
import { Section } from '@/public/Section';
import { colors, fonts, radius, space } from '@/theme/tokens';
import { SegmentedChoice } from '@/ui/Choice';

type Filter = 'all' | 'outings' | 'meetings' | 'events';
type View_ = 'list' | 'month';
type Month = { year: number; month0: number };

const UPCOMING_LIMIT = 50;
const fetchUpcoming = () => listUpcoming(UPCOMING_LIMIT);
const PAST_LIMIT = 20;
const MAX_CHIPS = 2;

// Same colours as the EventCard badges: outings orange, meetings green, events light.
function chipColors(type: EventType): { backgroundColor: string; color: string } {
  if (isOuting(type)) return { backgroundColor: colors.accent, color: colors.onAccent };
  if (type === 'meeting') return { backgroundColor: colors.primary, color: colors.onPrimary };
  return { backgroundColor: colors.tint, color: colors.primary };
}
const fetchPast = () => listPast(PAST_LIMIT);

function matches(filter: Filter, e: EventRow): boolean {
  if (filter === 'outings') return isOuting(e.type);
  if (filter === 'meetings') return e.type === 'meeting';
  if (filter === 'events') return e.type === 'event';
  return true;
}

// Events whose Madrid start date falls in the month.
function fetchMonth(m: Month): Promise<EventRow[]> {
  const next = shiftMonth(m.year, m.month0, 1);
  return listEvents(
    new Date(madridToUtc(monthStart(m.year, m.month0), '00:00')),
    new Date(madridToUtc(monthStart(next.year, next.month0), '00:00')),
  );
}

function monthTitle(m: Month, lang: 'ca' | 'es'): string {
  const s = new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'ca-ES', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(m.year, m.month0, 1)),
  );
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export default function CalendarScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'es' ? 'es' : 'ca';
  const [filter, setFilter] = useState<Filter>('all');
  const [view, setView] = useState<View_>('month');
  // "Now" is read only once hydrated: the pre-rendered HTML must not depend on the build date.
  const nowMs = useNow();
  const now = useMemo(() => {
    if (nowMs === null) return null;
    const ms = nowMs;
    const today = utcToMadridParts(new Date(ms).toISOString()).date;
    const [y, m] = today.split('-').map(Number);
    return { ms, today, month: { year: y, month0: m - 1 } as Month };
  }, [nowMs]);
  const [pickedMonth, setPickedMonth] = useState<Month | null>(null);
  const month = pickedMonth ?? now?.month ?? null;
  const [selected, setSelected] = useState<string | null>(null);

  const { data: upcoming } = useLoader(fetchUpcoming);
  const { data: pastEvents } = useLoader(fetchPast);
  const monthKey = month ? monthStart(month.year, month.month0) : null;
  const fetchMonthEvents = useCallback((): Promise<EventRow[]> => {
    if (!monthKey) return Promise.resolve([]);
    const [y, m] = monthKey.split('-').map(Number);
    return fetchMonth({ year: y, month0: m - 1 });
  }, [monthKey]);
  const { data: monthEvents } = useLoader(fetchMonthEvents);

  const changeView = (v: View_) => setView(v);
  const goMonth = (delta: number) => {
    if (!month) return;
    setPickedMonth(shiftMonth(month.year, month.month0, delta));
    setSelected(null);
  };

  const filters: { value: Filter; label: string }[] = (['all', 'outings', 'meetings', 'events'] as const).map((f) => ({
    value: f,
    label: t(`events.calendar.filters.${f}`),
  }));
  const views: { value: View_; label: string }[] = (['list', 'month'] as const).map((v) => ({ value: v, label: t(`events.calendar.views.${v}`) }));

  const listed = (upcoming ?? []).filter((e) => matches(filter, e));
  const pastListed = (pastEvents ?? []).filter((e) => matches(filter, e));
  const byDay = new Map<string, EventRow[]>();
  for (const e of monthEvents ?? []) {
    if (!matches(filter, e)) continue;
    const day = utcToMadridParts(e.starts_at).date;
    byDay.set(day, [...(byDay.get(day) ?? []), e]);
  }
  const dayEvents = selected ? (byDay.get(selected) ?? []) : [];
  const isPastEvent = (e: EventRow) => !!now && new Date(e.starts_at).getTime() < now.ms;
  const weekdays = t('events.calendar.weekdays', { returnObjects: true }) as string[];

  return (
    <ScrollView style={{ backgroundColor: colors.bg }}>
      <Section style={styles.band}>
        <View style={styles.titleRow}>
          <Text accessibilityRole="header" aria-level={1} style={styles.h1}>
            {t('events.calendar.title')}
          </Text>
        </View>
      </Section>

      <Section style={styles.content} innerStyle={{ gap: space.lg, maxWidth: 820 }}>
        <View style={styles.controls}>
          <SegmentedChoice label={t('events.calendar.filterLabel')} options={filters} value={filter} onChange={setFilter} />
          <SegmentedChoice label={t('events.calendar.viewLabel')} options={views} value={view} onChange={changeView} />
        </View>

        {view === 'list' ? (
          upcoming === undefined ? (
            <Text style={styles.p}>{t('common.loading')}</Text>
          ) : (
            <View style={{ gap: space.lg }}>
              {listed.length === 0 ? (
                <View style={styles.empty}>
                  <Text style={styles.p}>{t('events.calendar.empty')}</Text>
                </View>
              ) : (
                <View style={styles.list}>
                  {listed.map((e) => (
                    <EventCard key={e.id} event={e} />
                  ))}
                </View>
              )}
              {pastListed.length > 0 ? (
                <View style={styles.list}>
                  <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
                    {t('events.calendar.past')}
                  </Text>
                  {pastListed.map((e) => (
                    <EventCard key={e.id} event={e} past />
                  ))}
                </View>
              ) : null}
            </View>
          )
        ) : month ? (
          <View style={{ gap: space.md }}>
            <View style={styles.monthBar}>
              <Pressable accessibilityRole="button" accessibilityLabel={t('events.calendar.prevMonth')} onPress={() => goMonth(-1)} style={styles.arrow}>
                <Text style={styles.arrowText}>‹</Text>
              </Pressable>
              <Text accessibilityRole="header" aria-level={2} style={styles.monthTitle}>
                {monthTitle(month, lang)}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel={t('events.calendar.nextMonth')} onPress={() => goMonth(1)} style={styles.arrow}>
                <Text style={styles.arrowText}>›</Text>
              </Pressable>
            </View>
            <View style={styles.grid}>
              <View style={styles.week}>
                {weekdays.map((d) => (
                  <Text key={d} style={styles.weekday}>
                    {d}
                  </Text>
                ))}
              </View>
              {buildMonthGrid(month.year, month.month0).map((week, wi) => (
                <View key={wi} style={styles.week}>
                  {week.map((day, di) =>
                    day ? (
                      <Pressable
                        key={day}
                        accessibilityRole="button"
                        accessibilityLabel={day}
                        accessibilityState={{ selected: day === selected }}
                        onPress={() => setSelected(day)}
                        style={[styles.day, day === now?.today && styles.today, day === selected && styles.daySelected]}
                      >
                        <Text style={[styles.dayText, !!now && day < now.today && styles.dayPast, day === selected && styles.daySelectedText]}>
                          {Number(day.slice(8))}
                        </Text>
                        {(byDay.get(day) ?? []).slice(0, MAX_CHIPS).map((e) => (
                          <Text key={e.id} numberOfLines={1} style={{ ...styles.chip, ...chipColors(e.type) }}>
                            {e.title}
                          </Text>
                        ))}
                        {(byDay.get(day)?.length ?? 0) > MAX_CHIPS ? (
                          <Text style={styles.more}>{`+${(byDay.get(day)?.length ?? 0) - MAX_CHIPS}`}</Text>
                        ) : null}
                      </Pressable>
                    ) : (
                      <View key={`pad-${di}`} style={styles.day} />
                    ),
                  )}
                </View>
              ))}
            </View>
            {selected === null ? (
              <Text style={styles.p}>{t('events.calendar.pickDay')}</Text>
            ) : dayEvents.length === 0 ? (
              <Text style={styles.p}>{t('events.calendar.noEventsDay')}</Text>
            ) : (
              <View style={styles.list}>
                {dayEvents.map((e) => (
                  <EventCard key={e.id} event={e} past={isPastEvent(e)} />
                ))}
              </View>
            )}
          </View>
        ) : null}
      </Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  band: { backgroundColor: colors.primary, paddingBottom: space.xl },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: space.md, marginTop: space.lg },
  h1: { fontFamily: fonts.heading, fontSize: 40, lineHeight: 46, color: colors.onPrimary },
  h2: { fontFamily: fonts.heading, fontSize: 24, lineHeight: 30, color: colors.primary },
  content: { paddingVertical: space.xl },
  controls: { gap: space.md },
  p: { fontFamily: fonts.body, fontSize: 17, lineHeight: 26, color: colors.sub },
  empty: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: space.xl },
  list: { gap: space.md },
  monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthTitle: { fontFamily: fonts.heading, fontSize: 24, color: colors.body },
  arrow: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
  arrowText: { fontFamily: fonts.bodySemiBold, fontSize: 24, lineHeight: 26, color: colors.primary },
  grid: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: space.sm, gap: 2 },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.sub, paddingVertical: space.xs },
  day: { flex: 1, minHeight: 84, alignItems: 'stretch', justifyContent: 'flex-start', borderRadius: radius.sm, gap: 3, padding: 4, overflow: 'hidden' },
  today: { borderWidth: 1, borderColor: colors.accent },
  daySelected: { backgroundColor: colors.primary },
  dayText: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.body, textAlign: 'center' },
  dayPast: { color: colors.sub, opacity: 0.6 },
  daySelectedText: { color: colors.onPrimary, opacity: 1 },
  chip: { fontFamily: fonts.bodyMedium, fontSize: 11, lineHeight: 15, borderRadius: 4, paddingHorizontal: 4, overflow: 'hidden' },
  more: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.sub },
});
