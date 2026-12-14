import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Platform, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { Logo } from '@/public/Logo';
import { useViewportWidth } from '@/public/useWide';
import { clamp, colors, fonts } from '@/theme/tokens';
import { BackLink } from '@/ui/BackLink';
import { Chip } from '@/ui/Chip';
import { Aside, AsideSection, Block, DetailBody, Fact } from '@/ui/Detail';
import { ExternalLink } from '@/ui/ExternalLink';
import { Headline } from '@/ui/Headline';
import { MonoLabel } from '@/ui/MonoLabel';
import { PhotoCard } from '@/ui/PhotoCard';
import { PhotoHero } from '@/ui/PhotoHero';
import { Cell, Grid, SectionContainer } from '@/ui/Section';
import { StatsStrip } from '@/ui/StatsStrip';
import { TextLink } from '@/ui/TextLink';
import { Lead } from '@/ui/Text';

import { coverUrl } from './api';
import { dayParts, formatEventDate, shortDate, timeRange, utcToMadridParts } from './dates';
import { EventCard } from './EventCard';
import { catalogKeyOf, gearLabel } from './gearCatalog';
import type { Lending } from './gearLending';
import { gearItems, itineraryItems, outingStats, placeOf, placesInfo, splitTitle } from './presentation';
import { useNowYear } from './useNowYear';
import { isOuting, type EventCounts, type EventRow } from './types';

type Common = {
  event: EventRow;
  past: boolean;
  counts: EventCounts;
  lang: 'ca' | 'es';
  /** ParticipationPanel: our real actions (sign up, RSVP, share…). */
  actions: ReactNode;
  /** Error notice, participants, minutes: under the main text. */
  extras: ReactNode;
  /** Next items of the calendar, without this one. */
  more: EventRow[];
};

const n = (i: number) => `(0${i})`;

// "Què cal portar" as in the design: CSS grid repeat(auto-fill, minmax(min(100%, 240px), 1fr)),
// column gap 32 on web; a wrapping row of 240px-basis items on native.
const gearGrid = (
  Platform.OS === 'web'
    ? { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 240px), 1fr))', columnGap: 32 }
    : { flexDirection: 'row', flexWrap: 'wrap', columnGap: 32 }
) as unknown as ViewStyle;

function DateBox({ event, lang }: { event: EventRow; lang: 'ca' | 'es' }) {
  const d = dayParts(event.starts_at, lang);
  return (
    <AsideSection style={{ gap: 6 }}>
      <MonoLabel size={11} tone="muted">
        {d.weekday}
      </MonoLabel>
      <Text style={styles.dateLine}>{`${d.day} ${d.monthName} ${d.year}`}</Text>
    </AsideSection>
  );
}

/** Upcoming or past outing (sortida oficial/privada): photo hero, stats, text blocks, sticky aside. */
export function OutingDetail({
  event,
  past,
  counts,
  lang,
  actions,
  extras,
  more,
  wikilocUrl,
  lending = {},
}: Common & {
  wikilocUrl: string | null;
  /** Members only: catalog key → what the club lends (free units, /material link). */
  lending?: Record<string, Lending>;
}) {
  const { t } = useTranslation();
  const width = useViewportWidth();
  const nowYear = useNowYear();
  const [titleA, titleB] = splitTitle(event.title);
  const place = placeOf(event);
  const places = placesInfo(event.max_places, counts.accepted);
  const gear = gearItems(event.gear);
  const itinerary = itineraryItems(event.itinerary);
  const lendingFor = (token: string) => {
    const key = catalogKeyOf(token);
    return key ? lending[key] : undefined;
  };
  // The meeting time is the start time: "08:00 · Plaça Major".
  const meeting = [utcToMadridParts(event.starts_at).time, event.meeting_point.trim()].filter(Boolean).join(' · ');
  const facts = [
    { label: t('events.page.level'), value: event.level_notes },
    { label: t('events.page.transport'), value: event.transport },
    { label: t('events.page.guide'), value: event.guide },
    { label: t('events.page.priceMember'), value: event.price_member },
    { label: t('events.page.priceGuest'), value: event.price_guest },
  ].filter((f): f is { label: string; value: string } => !!f.value?.trim());
  const activity = event.discipline ? t(`events.page.disciplines.${event.discipline}`, { defaultValue: event.discipline }) : t(`events.types.${event.type}`);
  const status = past ? t('sortides.done') : places?.full ? t('events.page.waitlist') : t('events.page.open');
  let block = 0;
  const back = past ? { href: '/sortides', label: t('nav.outings') } : { href: '/calendari', label: t('nav.calendar') };
  const others = more.filter((e) => isOuting(e.type)).slice(0, 3);

  return (
    <>
      <PhotoHero
        image={coverUrl(event.cover_path)}
        top={
          <View style={styles.heroTop}>
            <BackLink href={back.href} label={back.label} />
            {place ? <MonoLabel tone="paper">{place}</MonoLabel> : null}
          </View>
        }
      >
        <View style={styles.chips}>
          <Chip label={activity} kind="mustard" size="md" />
          <Chip label={status} kind="outlineLight" size="md" />
        </View>
        <Headline line1={titleA} line2={titleB || undefined} tone="ink" size="detail" level={1} />
      </PhotoHero>
      <StatsStrip stats={outingStats(event, lang, t)} />
      <DetailBody
        main={
          <>
            {event.description.trim() ? (
              <Block label={`${n(++block)} ${t('events.page.aboutOuting')}`}>
                <Lead size={clamp(26, 2.6, 38, width)}>{event.description}</Lead>
              </Block>
            ) : null}
            {itinerary.length ? (
              <Block label={`${n(++block)} ${t('events.page.itineraryTitle')}`}>
                <View style={styles.planList}>
                  {itinerary.map((p, i) => (
                    <View key={`${i}-${p.time}-${p.text}`} style={styles.planRow}>
                      <Text style={styles.planTime}>{p.time}</Text>
                      <Text style={styles.planText}>{p.text}</Text>
                    </View>
                  ))}
                </View>
              </Block>
            ) : null}
            {gear.length ? (
              <Block label={`${n(++block)} ${t('events.page.gearTitle')}`}>
                <View style={gearGrid}>
                  {gear.map((g) => (
                    <View key={g} style={styles.gearRow} testID="gear-row">
                      <View style={styles.box} />
                      <View style={styles.gearBody}>
                        <Text style={styles.gearText}>{gearLabel(g, t)}</Text>
                        {lendingFor(g) ? (
                          <TextLink href={lendingFor(g)!.href} label={t('events.page.clubLends', { count: lendingFor(g)!.available })} />
                        ) : null}
                      </View>
                    </View>
                  ))}
                </View>
              </Block>
            ) : null}
            {wikilocUrl ? (
              <Block label={`${n(++block)} ${t('sortides.track')}`}>
                <ExternalLink url={wikilocUrl} style={styles.trackLink}>
                  {t('sortides.wikiloc')}
                </ExternalLink>
              </Block>
            ) : null}
            {extras}
          </>
        }
        aside={
          <Aside>
            <DateBox event={event} lang={lang} />
            {!past ? (
              <AsideSection>
                <View style={styles.placesHead}>
                  <MonoLabel size={11}>{t('events.page.signedUpLabel')}</MonoLabel>
                  <Text style={styles.placesCount}>
                    {places ? t('events.page.places', { accepted: counts.accepted, max: places.max }) : t('events.page.signedUp', { count: counts.accepted })}
                  </Text>
                </View>
                {places ? (
                  <>
                    <View style={styles.track}>
                      <View style={[styles.bar, { width: `${places.pct}%` }]} />
                    </View>
                    <MonoLabel size={11} tone="mustard">
                      {places.full ? t('events.page.waitlist') : t('events.page.freePlaces', { count: places.free })}
                    </MonoLabel>
                  </>
                ) : null}
              </AsideSection>
            ) : null}
            <Fact label={t('events.page.meeting')} value={meeting} />
            {facts.map((f) => (
              <Fact key={f.label} label={f.label} value={f.value.trim()} />
            ))}
            {event.destination.trim() ? <Fact label={t('events.page.destination')} value={event.destination} /> : null}
            {event.location.trim() ? <Fact label={t('events.page.location')} value={event.location} /> : null}
            <AsideSection last>
              {actions}
              {!past && event.type === 'official_outing' ? <Text style={styles.note}>{t('public.aboutOpen')}</Text> : null}
            </AsideSection>
          </Aside>
        }
      />
      {others.length > 0 ? (
        <SectionContainer style={styles.moreBand} innerStyle={{ paddingVertical: clamp(56, 7, 104, width), gap: 32 }}>
          <View style={styles.moreHead}>
            <Headline line1={t('public.upcomingTitle')} line2={t('public.upcomingTitleAccent')} size="band" />
            <BackLink href="/calendari" label={t('public.seeCalendar')} tone="paper" />
          </View>
          <Grid gap={clamp(16, 2, 24, width)} rowGap={32}>
            {others.map((e) => (
              <Cell key={e.id} basis={300}>
                <PhotoCard
                  href={`/events/${e.id}`}
                  title={e.title}
                  image={coverUrl(e.cover_path)}
                  badge={shortDate(e.starts_at, lang, nowYear)}
                  eyebrow={[e.discipline ? t(`events.page.disciplines.${e.discipline}`, { defaultValue: e.discipline }) : t(`events.types.${e.type}`), placeOf(e)].filter(Boolean).join(' · ')}
                  aspect={4 / 3}
                  titleSize={28}
                />
              </Cell>
            ))}
          </Grid>
        </SectionContainer>
      ) : null}
    </>
  );
}

/** Meeting or event: ink hero (photo with date tab, or a big outlined date), body and aside. */
export function GatheringDetail({ event, past, lang, actions, extras, more, counts }: Common) {
  const { t } = useTranslation();
  const width = useViewportWidth();
  const nowYear = useNowYear();
  const meeting = event.type === 'meeting';
  const cover = coverUrl(event.cover_path);
  const d = dayParts(event.starts_at, lang);
  const place = placeOf(event);
  const titleSize = clamp(52, 7, 120, width);
  const back = past ? { href: '/esdeveniments', label: t('nav.events') } : { href: '/calendari', label: t('nav.calendar') };
  const membersOnly = meeting || !event.is_public;
  const mapsUrl = place ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}` : null;

  return (
    <>
      <SectionContainer style={{ backgroundColor: colors.ink }} innerStyle={{ paddingTop: 24, paddingBottom: clamp(48, 6, 88, width), gap: clamp(40, 6, 88, width) }}>
        <BackLink href={back.href} label={back.label} />
        <Grid gap={clamp(32, 5, 72, width)} style={{ alignItems: 'flex-end' }}>
          <Cell basis={420} style={{ gap: 28 }}>
            <View style={styles.chips}>
              <Chip label={t(`events.types.${event.type}`)} kind={meeting ? 'mustardOutline' : 'mustard'} size="md" />
              <Chip label={t(membersOnly ? 'events.page.forMembers' : 'events.page.openToAll')} kind="outlineLight" size="md" />
            </View>
            <Text accessibilityRole="header" aria-level={1} style={{ fontFamily: fonts.serif, fontSize: titleSize, lineHeight: Math.round(titleSize * 0.98), color: colors.paper }}>
              {event.title}
            </Text>
            <MonoLabel size={13} tone="mustardLight">
              {formatEventDate(event.starts_at, event.ends_at, lang, nowYear)}
            </MonoLabel>
          </Cell>
          <Cell basis={420} style={{ alignItems: cover ? 'stretch' : 'flex-end' }}>
            {cover ? (
              <View style={styles.coverBox}>
                <Image source={{ uri: cover }} style={styles.fill} resizeMode="cover" accessibilityIgnoresInvertColors />
                <View style={styles.dateTab}>
                  <Text style={styles.dateTabDay}>{d.day}</Text>
                  <MonoLabel size={11}>{d.month}</MonoLabel>
                </View>
              </View>
            ) : (
              <View style={styles.noPhoto}>
                <Logo size={120} onDark style={{ opacity: 0.9, transform: [{ rotate: '-8deg' }] }} />
                <View style={styles.bigDate}>
                  <Text style={[styles.bigDateDay, { fontSize: clamp(96, 11, 176, width), lineHeight: Math.round(clamp(96, 11, 176, width) * 0.85) }]}>{d.day}</Text>
                  <MonoLabel size={13} tone="paper" em={0.16}>{`${d.monthName} ${d.year}`}</MonoLabel>
                </View>
              </View>
            )}
          </Cell>
        </Grid>
      </SectionContainer>
      <DetailBody
        main={
          <>
            {event.description.trim() ? (
              <Block label={`${n(1)} ${t('events.page.aboutEvent')}`}>
                <Lead size={clamp(26, 2.6, 38, width)}>{event.description}</Lead>
              </Block>
            ) : null}
            {extras}
          </>
        }
        aside={
          <Aside>
            <Fact label={t('events.stats.date')} value={`${d.weekday} ${d.day} ${d.monthName} ${d.year}`} />
            <Fact label={t('events.stats.time')} value={timeRange(event.starts_at, event.ends_at)} />
            {place ? <Fact label={t('events.page.location')} value={place} /> : null}
            {counts.going > 0 ? <Fact label={t('events.page.goingLabel')} value={t('events.page.goingCount', { count: counts.going })} /> : null}
            <AsideSection last>
              {actions}
              {mapsUrl ? (
                <ExternalLink url={mapsUrl} style={styles.mapLink}>
                  {`${t('events.page.directions')} →`}
                </ExternalLink>
              ) : null}
            </AsideSection>
          </Aside>
        }
      />
      {more.length > 0 ? (
        <SectionContainer style={styles.moreBand} innerStyle={{ paddingVertical: clamp(56, 7, 104, width), gap: 24 }}>
          <View style={styles.moreHead}>
            <Headline line1={t('events.page.alsoTitle')} line2={t('events.page.alsoTitleAccent')} size="band" />
            <BackLink href="/calendari" label={t('public.seeCalendar')} tone="paper" />
          </View>
          <View style={{ borderTopWidth: 2, borderTopColor: colors.ink }}>
            {more.slice(0, 4).map((e) => (
              <EventCard key={e.id} event={e} variant="compact" />
            ))}
          </View>
        </SectionContainer>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, flexShrink: 1, maxWidth: '100%' },
  dateLine: { fontFamily: fonts.serif, fontSize: 34, lineHeight: 36, color: colors.ink },
  gearRow: { flexBasis: 240, flexGrow: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: 'rgba(22,41,31,0.25)' },
  box: { width: 14, height: 14, borderWidth: 1.5, borderColor: colors.ink },
  gearBody: { flex: 1, minWidth: 0, gap: 4 },
  gearText: { fontFamily: fonts.body, fontSize: 17, lineHeight: 24, color: colors.ink },
  planList: { borderTopWidth: 2, borderTopColor: colors.ink },
  planRow: { flexDirection: 'row', alignItems: 'baseline', gap: 24, paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: colors.ink },
  planTime: { width: 96, fontFamily: fonts.display, fontSize: 32, lineHeight: 34, color: colors.ink, textTransform: 'uppercase' },
  planText: { flex: 1, minWidth: 0, fontFamily: fonts.body, fontSize: 18, lineHeight: 25, color: colors.ink },
  trackLink: {
    alignSelf: 'flex-start',
    fontFamily: fonts.monoMedium,
    fontSize: 13,
    letterSpacing: 1.3,
    textTransform: 'uppercase',
    color: colors.ink,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: 2,
    paddingVertical: 16,
    paddingHorizontal: 24,
  },
  placesHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 },
  placesCount: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, color: colors.ink },
  track: { height: 8, backgroundColor: colors.placeholder },
  bar: { height: 8, backgroundColor: colors.ink },
  note: { fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: colors.muted, marginTop: 6 },
  moreBand: { borderTopWidth: 1, borderTopColor: colors.ink },
  moreHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 24 },
  coverBox: { width: '100%', aspectRatio: 4 / 3, backgroundColor: colors.ink2 },
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  dateTab: { position: 'absolute', top: -1, right: -1, backgroundColor: colors.mustard, paddingVertical: 14, paddingHorizontal: 18, alignItems: 'center' },
  dateTabDay: { fontFamily: fonts.display, fontSize: 56, lineHeight: 50, color: colors.ink },
  noPhoto: { flexDirection: 'row', alignItems: 'flex-end', gap: 24 },
  bigDate: { borderWidth: 1, borderColor: colors.paper, paddingVertical: 20, paddingHorizontal: 28, alignItems: 'center', gap: 10 },
  bigDateDay: { fontFamily: fonts.display, color: colors.paper },
  mapLink: {
    textAlign: 'center',
    fontFamily: fonts.mono,
    fontSize: 12,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: colors.ink,
    paddingVertical: 10,
  },
});
