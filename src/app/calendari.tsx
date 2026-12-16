import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { coverUrl, listEvents, listPast, listUpcoming } from '@/events/api';
import { focusFor } from '@/events/coverFocus';
import { madridToUtc, shortDate, utcToMadridParts } from '@/events/dates';
import { EventCard } from '@/events/EventCard';
import { MonthGroups } from '@/events/MonthGroups';
import { SubscribeCalendar } from '@/events/SubscribeCalendar';
import { buildMonthGrid, monthStart, shiftMonth } from '@/events/monthGrid';
import { chipKindFor } from '@/events/presentation';
import { isOuting, type EventRow } from '@/events/types';
import { useNowYear } from '@/events/useNowYear';
import { useLoader } from '@/lib/useLoader';
import { useNow } from '@/lib/useNow';
import { useViewportWidth, useWide } from '@/public/useWide';
import { EditablePageHeader } from '@/sections/EditablePageHeader';
import { EditableSection, useSectionContent } from '@/sections/EditableSection';
import { buttonsFor, DataPanel, SectionBand, SectionIntro, SectionPhotos } from '@/sections/parts';
import { listReports } from '@/sortides/api';
import { ReportCard, sortNewestFirst } from '@/sortides/ReportCard';
import { eventHref } from '@/sortides/routes';
import { clamp, colors, fonts, radius } from '@/theme/tokens';
import { ButtonLink } from '@/ui/ButtonLink';
import { SegmentedChoice } from '@/ui/Choice';
import { chipStyle } from '@/ui/Chip';
import { MonoLabel } from '@/ui/MonoLabel';
import { PhotoCard } from '@/ui/PhotoCard';
import { Page } from '@/ui/Screen';
import { Grid, PhotoCardCell, SectionContainer } from '@/ui/Section';

type Filter = 'all' | 'outings' | 'meetings' | 'events';
type View_ = 'list' | 'month';
type Month = { year: number; month0: number };

const UPCOMING_LIMIT = 50;
const fetchUpcoming = () => listUpcoming(UPCOMING_LIMIT);
const PAST_LIMIT = 20;
const MAX_CHIPS = 2;
const fetchPast = () => listPast(PAST_LIMIT);
/** How many past outings and events the archive sections at the bottom show. */
const ARCHIVE_COUNT = 3;
const fetchOutingReports = () => listReports({ kind: 'outings' });
const fetchEventReports = () => listReports({ kind: 'events' });

// Month-cell chips: same colours as everywhere (sortida ink, esdeveniment mustard, reunió outline).
function cellChip(e: EventRow) {
  const base = chipStyle(chipKindFor(e.type));
  return {
    ...base,
    alignSelf: 'stretch' as const,
    borderRadius: radius.control,
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
    lineHeight: 15,
    letterSpacing: 0,
    textTransform: 'none' as const,
    paddingHorizontal: 6,
    paddingVertical: 4,
  };
}

/** Below this width month cells (~45 px on a phone) are too narrow for titles: they show a dot per event. */
export const MONTH_DOTS_BELOW = 640;

// Phone month-cell marker: a dot in the event's chip colours.
function cellDot(e: EventRow) {
  const base = chipStyle(chipKindFor(e.type));
  return { width: 8, height: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: base.borderColor, backgroundColor: base.backgroundColor };
}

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
  const width = useViewportWidth();
  // The filter bar sticks under the header only where there is height to spare (not on phones).
  const wide = useWide();
  const [filter, setFilter] = useState<Filter>('all');
  // Month first (the owner's choice); the design's list view is one tap away.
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
  const { data: outingReports } = useLoader(fetchOutingReports);
  const { data: eventReports } = useLoader(fetchEventReports);
  const nowYear = useNowYear();
  const monthKey = month ? monthStart(month.year, month.month0) : null;
  const fetchMonthEvents = useCallback((): Promise<EventRow[]> => {
    if (!monthKey) return Promise.resolve([]);
    const [y, m] = monthKey.split('-').map(Number);
    return fetchMonth({ year: y, month0: m - 1 });
  }, [monthKey]);
  const { data: monthEvents } = useLoader(fetchMonthEvents);

  const goMonth = (delta: number) => {
    if (!month) return;
    setPickedMonth(shiftMonth(month.year, month.month0, delta));
    setSelected(null);
  };

  const all = upcoming ?? [];
  // The counts follow what the view shows: the upcoming list, or the displayed month (past days too).
  const counted = view === 'month' ? monthEvents : upcoming;
  const filters = (['all', 'outings', 'meetings', 'events'] as const).map((f) => ({
    value: f,
    label: t(`events.calendar.filters.${f}`),
    count: counted ? counted.filter((e) => matches(f, e)).length : undefined,
  }));
  const views = (['list', 'month'] as const).map((v) => ({ value: v, label: t(`events.calendar.views.${v}`) }));

  const listed = all.filter((e) => matches(filter, e));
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
  const dots = width < MONTH_DOTS_BELOW;
  const cellHeight = width >= 900 ? 128 : dots ? 60 : 84;
  const weeks = month ? buildMonthGrid(month.year, month.month0) : [];
  const bottomPad = clamp(80, 10, 140, width);
  // The archive at the bottom of the month view: the newest outings with a crònica, and the club's
  // past events. The list view already ends with every past activity («Anteriors»), so not there.
  const showArchive = view === 'month';
  // What's coming first: the next outings (meetings and events are in the calendar above).
  const nextOutings = showArchive ? all.filter((e) => isOuting(e.type)).slice(0, ARCHIVE_COUNT) : [];
  const lastOutings = showArchive ? sortNewestFirst(outingReports ?? []).slice(0, ARCHIVE_COUNT) : [];
  const lastEvents = showArchive ? (pastEvents ?? []).filter((e) => !isOuting(e.type)).slice(0, ARCHIVE_COUNT) : [];
  const eventReportOf = new Map((eventReports ?? []).map((r) => [r.eventId, r]));
  // A past event with a crònica opens it, everything else its event page (ids loaded once above).
  const reportIds = outingReports && eventReports ? new Set([...outingReports, ...eventReports].map((r) => r.eventId)) : undefined;
  const hrefOf = (e: EventRow) => eventHref(e, reportIds, now?.ms);
  const archivePad = { paddingVertical: clamp(56, 7, 104, width), gap: 32 };
  const archiveHead = { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'flex-end' as const, flexWrap: 'wrap' as const, gap: 24 };
  const gridGap = clamp(16, 2, 24, width);
  const gridRowGap = clamp(24, 3, 40, width);
  // The archive bands draw their rule only under a paper neighbour (`ruleAfter`).
  const subscribeBg = useSectionContent('calendari/subscriu').bg;
  const outingsBg = useSectionContent('calendari/sortides-fetes').bg;
  const nextBg = useSectionContent('calendari/sortides-properes').bg;
  const aboveOutings = nextOutings.length > 0 ? nextBg : subscribeBg;

  return (
    <Page stickyHeaderIndices={wide ? [1] : undefined}>
      {/* One child, so the filter bar stays sticky index 1 (the edit bar sits outside the scroll view). */}
      <EditablePageHeader address="calendari/capcalera" />

      <SectionContainer style={styles.filterBar} innerStyle={styles.filterInner}>
        <SegmentedChoice inline label={t('events.calendar.filterLabel')} options={filters} value={filter} onChange={setFilter} />
        <SegmentedChoice inline label={t('events.calendar.viewLabel')} options={views} value={view} onChange={setView} />
      </SectionContainer>

      <SectionContainer innerStyle={{ paddingTop: view === 'list' ? 24 : 32, paddingBottom: bottomPad, gap: 56 }}>
        {view === 'list' ? (
          upcoming === undefined ? (
            <MonoLabel tone="muted">{t('common.loading')}</MonoLabel>
          ) : (
            <>
              {listed.length === 0 ? (
                <Text style={styles.empty}>{t('events.calendar.empty')}</Text>
              ) : (
                <MonthGroups events={listed} lang={lang} />
              )}
              {pastListed.length > 0 ? (
                <View>
                  <View style={styles.groupHead}>
                    <Text accessibilityRole="header" aria-level={2} style={styles.groupTitle}>
                      {t('events.calendar.past')}
                    </Text>
                  </View>
                  {pastListed.map((e) => (
                    <EventCard key={e.id} event={e} past href={hrefOf(e)} />
                  ))}
                </View>
              ) : null}
            </>
          )
        ) : month ? (
          <View style={{ gap: 20 }}>
            <View style={styles.monthBar}>
              <Pressable accessibilityRole="button" accessibilityLabel={t('events.calendar.prevMonth')} onPress={() => goMonth(-1)} style={StyleSheet.flatten([styles.arrow, dots && styles.arrowSmall])}>
                <Text style={styles.arrowText}>←</Text>
              </Pressable>
              <Text accessibilityRole="header" aria-level={2} style={[styles.monthTitle, { fontSize: clamp(26, 4.5, 64, width) }]}>
                {monthTitle(month, lang)}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel={t('events.calendar.nextMonth')} onPress={() => goMonth(1)} style={StyleSheet.flatten([styles.arrow, dots && styles.arrowSmall])}>
                <Text style={styles.arrowText}>→</Text>
              </Pressable>
            </View>
            <View style={styles.grid}>
              <View style={styles.week}>
                {weekdays.map((d, di) => (
                  <View key={d} style={[styles.weekdayCell, di === weekdays.length - 1 && styles.lastCol]}>
                    <MonoLabel size={11} em={0.12}>
                      {d}
                    </MonoLabel>
                  </View>
                ))}
              </View>
              {weeks.map((week, wi) => (
                <View key={wi} style={styles.week}>
                  {week.map((day, di) => {
                    // The grid draws the outer frame; cells only draw the inner rules.
                    const edge = [di === week.length - 1 && styles.lastCol, wi === weeks.length - 1 && styles.lastRow];
                    if (!day) return <View key={`pad-${di}`} style={[styles.day, ...edge, styles.dayOut, { minHeight: cellHeight }]} />;
                    const isToday = day === now?.today;
                    const items = byDay.get(day) ?? [];
                    return (
                      <Pressable
                        key={day}
                        accessibilityRole="button"
                        accessibilityLabel={day}
                        accessibilityState={{ selected: day === selected }}
                        onPress={() => setSelected(day)}
                        style={[styles.day, ...edge, { minHeight: cellHeight }, isToday && styles.today, day === selected && styles.daySelected]}
                      >
                        {/* Drawn inside the cell, so selecting a day never moves the grid's rules. */}
                        {day === selected ? <View testID="calendar-day-selected" pointerEvents="none" style={styles.selectedFrame} /> : null}
                        <Text style={[styles.dayText, dots && styles.dayTextSmall, isToday && styles.todayText, !!now && day < now.today && styles.dayPast]}>
                          {Number(day.slice(8))}
                        </Text>
                        {dots ? (
                          items.length > 0 ? (
                            <View style={styles.dots} aria-hidden>
                              {items.slice(0, 3).map((e) => (
                                <View key={e.id} testID="calendar-dot" style={cellDot(e)} />
                              ))}
                            </View>
                          ) : null
                        ) : (
                          <>
                            {items.slice(0, MAX_CHIPS).map((e) => (
                              <Text key={e.id} numberOfLines={2} style={cellChip(e)}>
                                {e.title}
                              </Text>
                            ))}
                            {items.length > MAX_CHIPS ? <MonoLabel size={10}>{`+${items.length - MAX_CHIPS}`}</MonoLabel> : null}
                          </>
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
            <View style={styles.legend}>
              {(['official_outing', 'event', 'meeting'] as const).map((k) => (
                <View key={k} style={styles.legendItem}>
                  <View style={[styles.swatch, k === 'official_outing' && { backgroundColor: colors.ink }, k === 'event' && { backgroundColor: colors.mustard }]} />
                  <MonoLabel size={11}>{t(`events.calendar.legend.${k}`)}</MonoLabel>
                </View>
              ))}
            </View>
            {selected === null ? (
              <MonoLabel tone="muted">{t('events.calendar.pickDay')}</MonoLabel>
            ) : dayEvents.length === 0 ? (
              <MonoLabel tone="muted">{t('events.calendar.noEventsDay')}</MonoLabel>
            ) : (
              <View style={styles.rule}>
                {dayEvents.map((e) => (
                  <EventCard key={e.id} event={e} past={isPastEvent(e)} href={hrefOf(e)} />
                ))}
              </View>
            )}
          </View>
        ) : null}
      </SectionContainer>

      <SubscribeCalendar last={nextOutings.length === 0 && lastOutings.length === 0 && lastEvents.length === 0} />

      {nextOutings.length > 0 ? (
        <EditableSection address="calendari/sortides-properes" last={lastOutings.length === 0 && lastEvents.length === 0}>
          {(c) => (
            <SectionBand c={c} rule above={subscribeBg} innerStyle={archivePad}>
              <View style={archiveHead}>
                <SectionIntro c={c} />
                <SectionPhotos c={c} style={{ maxWidth: 420 }} />
                <ButtonLink href="/sortides" label={`${t('sortides.allLink')} →`} variant={buttonsFor(c.tone)[1]} />
              </View>
              <DataPanel c={c}>
                <Grid gap={gridGap} rowGap={gridRowGap}>
                  {nextOutings.map((e) => (
                    <PhotoCardCell key={e.id}>
                      <PhotoCard
                        href={hrefOf(e)}
                        title={e.title}
                        image={coverUrl(e.cover_path)}
                        focus={focusFor(e.cover_focus, e.cover_path)}
                        badge={shortDate(e.starts_at, lang, nowYear)}
                        eyebrow={t(`events.types.${e.type}`)}
                        aspect={4 / 3}
                        titleSize={24}
                      />
                    </PhotoCardCell>
                  ))}
                </Grid>
              </DataPanel>
            </SectionBand>
          )}
        </EditableSection>
      ) : null}

      {lastOutings.length > 0 ? (
        <EditableSection address="calendari/sortides-fetes" last={lastEvents.length === 0}>
          {(c) => (
            <SectionBand c={c} rule above={aboveOutings} innerStyle={archivePad}>
              <View style={archiveHead}>
                <SectionIntro c={c} />
                <SectionPhotos c={c} style={{ maxWidth: 420 }} />
                <ButtonLink href="/sortides" label={t('sortides.archiveLink')} variant={buttonsFor(c.tone)[1]} />
              </View>
              <DataPanel c={c}>
                <Grid gap={gridGap} rowGap={gridRowGap}>
                  {lastOutings.map((r) => (
                    <PhotoCardCell key={r.eventId}>
                      <ReportCard report={r} aspect={4 / 3} titleSize={24} />
                    </PhotoCardCell>
                  ))}
                </Grid>
              </DataPanel>
            </SectionBand>
          )}
        </EditableSection>
      ) : null}

      {lastEvents.length > 0 ? (
        <EditableSection address="calendari/esdeveniments-fets" last>
          {(c) => (
            <SectionBand c={c} rule above={lastOutings.length > 0 ? outingsBg : aboveOutings} innerStyle={archivePad}>
              <View style={archiveHead}>
                <SectionIntro c={c} />
                <SectionPhotos c={c} style={{ maxWidth: 420 }} />
                <ButtonLink href="/esdeveniments" label={t('esdeveniments.archiveLink')} variant={buttonsFor(c.tone)[1]} />
              </View>
              <DataPanel c={c}>
                <Grid gap={gridGap} rowGap={gridRowGap}>
                  {lastEvents.map((e) => {
                    const report = eventReportOf.get(e.id);
                    return (
                      <PhotoCardCell key={e.id}>
                        <PhotoCard
                          href={hrefOf(e)}
                          title={e.title}
                          image={report?.cover ?? coverUrl(e.cover_path)}
                          focus={report ? report.coverFocus : focusFor(e.cover_focus, e.cover_path)}
                          badge={shortDate(e.starts_at, lang, nowYear)}
                          eyebrow={t(`events.types.${e.type}`)}
                          aspect={4 / 3}
                          titleSize={24}
                        />
                      </PhotoCardCell>
                    );
                  })}
                </Grid>
              </DataPanel>
            </SectionBand>
          )}
        </EditableSection>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  filterBar: { backgroundColor: colors.paper, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.ink },
  filterInner: { paddingVertical: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 },
  empty: { fontFamily: fonts.serifItalic, fontSize: 36, lineHeight: 42, color: colors.ink, paddingVertical: 56 },
  groupHead: { paddingTop: 24, paddingBottom: 16, borderBottomWidth: 2, borderBottomColor: colors.ink },
  groupTitle: { fontFamily: fonts.serifItalic, fontSize: 44, lineHeight: 46, color: colors.ink },
  rule: { borderTopWidth: 2, borderTopColor: colors.ink },
  monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  monthTitle: { fontFamily: fonts.serifItalic, color: colors.ink, textAlign: 'center', flexShrink: 1 },
  arrow: { width: 52, height: 52, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', borderColor: colors.ink, borderWidth: 1 },
  arrowSmall: { width: 44, height: 44 },
  arrowText: { fontSize: 20, color: colors.ink },
  // A table, so a rounded panel: the frame is the grid's, cells draw only the rules between them.
  grid: { borderWidth: 1, borderTopWidth: 2, borderColor: colors.ink, borderRadius: radius.panel, overflow: 'hidden' },
  lastCol: { borderRightWidth: 0 },
  lastRow: { borderBottomWidth: 0 },
  week: { flexDirection: 'row' },
  weekdayCell: { flex: 1, paddingVertical: 10, paddingHorizontal: 8, borderRightWidth: 1, borderBottomWidth: 1, borderColor: colors.ink },
  day: { flex: 1, minWidth: 0, padding: 6, gap: 4, borderRightWidth: 1, borderBottomWidth: 1, borderColor: colors.ink, overflow: 'hidden' },
  dayOut: { opacity: 0.35 },
  today: { backgroundColor: colors.paperRaised },
  daySelected: { backgroundColor: colors.paperRaised },
  selectedFrame: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderWidth: 2, borderColor: colors.ink },
  dots: { flexDirection: 'row', flexWrap: 'wrap', gap: 3 },
  dayTextSmall: { fontSize: 20, lineHeight: 22 },
  dayText: { fontFamily: fonts.display, fontSize: 26, lineHeight: 28, color: colors.ink },
  todayText: { color: colors.mustardText },
  dayPast: { opacity: 0.5 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 20 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  swatch: { width: 14, height: 14, borderWidth: 1, borderColor: colors.ink },
});
