import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Platform, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { Logo } from '@/public/Logo';
import { useViewportWidth, useWide } from '@/public/useWide';
import { clamp, colors, fonts, pageTop, radius } from '@/theme/tokens';
import { BackLink } from '@/ui/BackLink';
import { Chip } from '@/ui/Chip';
import { Aside, AsideSection, Block, DetailBody, Fact } from '@/ui/Detail';
import { Headline } from '@/ui/Headline';
import { MonoLabel } from '@/ui/MonoLabel';
import { PhotoCard } from '@/ui/PhotoCard';
import { PageHero } from '@/ui/PageTop';
import { Grid, PhotoCardCell, SectionContainer } from '@/ui/Section';
import { StatsStrip } from '@/ui/StatsStrip';
import { TextLink } from '@/ui/TextLink';
import { ShareButton } from '@/ui/ShareButton';
import { Lead } from '@/ui/Text';

import { coverUrl } from './api';
import { focusFor } from './coverFocus';
import { dayParts, formatEventDate, shortDate, timeRange } from './dates';
import { EventCard } from './EventCard';
import { catalogKeyOf, gearLabel, groupGear, parseGear } from './gearCatalog';
import type { Lending } from './gearLending';
import { PlaceFact } from './PlaceFact';
import type { ShareContent } from './share';
import { pinOf, placeOfRow } from './places';
import { formatPrice, itineraryItems, outingStats, placeOf, placesInfo, splitTitle } from './presentation';
import { hasRouteSection, RouteSection } from './RouteSection';
import type { EventTrack } from './trackApi';
import { hasTrackSection, TrackSection, trackUrlsOf } from './TrackSection';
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
  /** The "Organitza" card, at the top of the aside (members only). */
  organizer?: ReactNode;
  /** What «Comparteix» sends: always the last section of the aside. */
  share: ShareContent;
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

/** The aside's date: weekday over the full date. Same on every event page and crònica. */
export function DateBox({ event, lang }: { event: EventRow; lang: 'ca' | 'es' }) {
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

/** The aside's time row, right under the date. */
export function TimeFact({ event }: { event: Pick<EventRow, 'starts_at' | 'ends_at'> }) {
  const { t } = useTranslation();
  return <Fact label={t('events.stats.time')} value={timeRange(event.starts_at, event.ends_at)} />;
}

/**
 * «Inscrits»: who signed up (accepted on an outing, "Hi aniré" on a meeting or club event), with
 * the places bar and the free places when the event has a limit. On every event page and crònica.
 */
export function SignedUpSection({ event, counts, past }: { event: Pick<EventRow, 'type' | 'max_places'>; counts: EventCounts; past: boolean }) {
  const { t } = useTranslation();
  const signedUp = isOuting(event.type) ? counts.accepted : counts.going;
  const places = placesInfo(event.max_places, signedUp);
  return (
    <AsideSection>
      <View style={styles.placesHead}>
        <MonoLabel size={11}>{t('events.page.signedUpLabel')}</MonoLabel>
        <Text style={styles.placesCount}>{places ? t('events.page.places', { accepted: signedUp, max: places.max }) : t('events.page.signedUp', { count: signedUp })}</Text>
      </View>
      {places ? (
        <View style={styles.track}>
          <View style={[styles.bar, { width: `${places.pct}%` }]} />
        </View>
      ) : null}
      {places && !past ? (
        <MonoLabel size={11} tone="mustard">
          {places.full ? t('events.page.waitlist') : t('events.page.freePlaces', { count: places.free })}
        </MonoLabel>
      ) : null}
    </AsideSection>
  );
}

/** «Comparteix», the last section of every aside (event pages and crònicas). */
export function ShareSection({ content }: { content: ShareContent }) {
  return (
    <AsideSection last>
      <ShareButton content={content} />
    </AsideSection>
  );
}

/** The header without a photo: the club logo and the big date (outings and club events alike). */
function NoPhotoDate({ event, lang }: { event: EventRow; lang: 'ca' | 'es' }) {
  const width = useViewportWidth();
  const d = dayParts(event.starts_at, lang);
  const bigDay = clamp(56, 5.5, 88, width);
  return (
    <View testID="hero-no-photo" style={styles.noPhoto}>
      <Logo size={clamp(56, 5, 88, width)} onDark style={{ opacity: 0.9, transform: [{ rotate: '-8deg' }] }} />
      <View style={styles.bigDate}>
        <Text style={[styles.bigDateDay, { fontSize: bigDay, lineHeight: Math.round(bigDay * 0.85) }]}>{d.day}</Text>
        <MonoLabel size={13} tone="paper" em={0.16}>{`${d.monthName} ${d.year}`}</MonoLabel>
      </View>
    </View>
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
  organizer,
  share,
  more,
  wikilocUrl,
  tracks,
  lending = {},
}: Common & {
  wikilocUrl: string | null;
  /** The outing's GPX tracks (event_tracks), in order. */
  tracks: EventTrack[];
  /** Members only: catalog key → what the club lends (free units, /material link). */
  lending?: Record<string, Lending>;
}) {
  const { t } = useTranslation();
  const width = useViewportWidth();
  const nowYear = useNowYear();
  const [titleA, titleB] = splitTitle(event.title);
  const place = placeOf(event);
  const places = placesInfo(event.max_places, counts.accepted);
  const gear = groupGear(parseGear(event.gear), t, lang);
  const itinerary = itineraryItems(event.itinerary);
  const lendingFor = (token: string) => {
    const key = catalogKeyOf(token);
    return key ? lending[key] : undefined;
  };
  // The time has its own row (TimeFact), as on every event page.
  const meeting = event.meeting_point.trim();
  const facts = [
    { label: t('events.page.level'), value: event.level_notes },
    { label: t('events.page.transport'), value: event.transport },
    { label: t('events.page.guide'), value: event.guide },
    { label: t('events.page.priceMember'), value: event.price_member && formatPrice(event.price_member, t) },
    { label: t('events.page.priceGuest'), value: event.price_guest && formatPrice(event.price_guest, t) },
  ].filter((f): f is { label: string; value: string } => !!f.value?.trim());
  const activity = event.discipline ? t(`events.page.disciplines.${event.discipline}`, { defaultValue: event.discipline }) : t(`events.types.${event.type}`);
  const status = past ? t('sortides.done') : places?.full ? t('events.page.waitlist') : t('events.page.open');
  const meetingPin = pinOf(placeOfRow(event, 'meetingPoint'));
  const destinationPin = pinOf(placeOfRow(event, 'destination'));
  let block = 0;
  const back = past ? { href: '/sortides', label: t('nav.outings') } : { href: '/calendari', label: t('nav.calendar') };

  return (
    <>
      <PageHero
        image={coverUrl(event.cover_path)}
        focus={focusFor(event.cover_focus, event.cover_path)}
        aside={event.cover_path ? undefined : <NoPhotoDate event={event} lang={lang} />}
        title={{ line1: titleA, line2: titleB || undefined }}
        top={
          <View style={styles.heroTop}>
            <BackLink href={back.href} label={back.label} />
            {place ? <MonoLabel tone="paper">{place}</MonoLabel> : null}
          </View>
        }
        eyebrow={
          <View style={styles.chips}>
            <Chip label={activity} kind="mustard" size="md" />
            <Chip label={status} kind="outlineLight" size="md" />
          </View>
        }
      />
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
                {gear.map((group) => (
                  <View key={group.key} testID="gear-group" style={styles.gearGroup}>
                    <Text accessibilityRole="header" style={styles.gearGroupTitle}>
                      {t(`events.gearCatalog.groups.${group.key}`)}
                    </Text>
                    <View style={gearGrid}>
                      {group.items.map((g) => (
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
                  </View>
                ))}
              </Block>
            ) : null}
            {hasRouteSection(meetingPin, destinationPin) ? (
              <RouteSection label={`${n(++block)} ${t('events.route.title')}`} from={meetingPin!} to={destinationPin!} />
            ) : null}
            {hasTrackSection(tracks, trackUrlsOf(event, wikilocUrl)) ? (
              <TrackSection label={`${n(++block)} ${t('events.track.title')}`} tracks={tracks} trackUrls={trackUrlsOf(event, wikilocUrl)} />
            ) : null}
            {extras}
          </>
        }
        aside={
          <Aside>
            {organizer}
            <DateBox event={event} lang={lang} />
            <TimeFact event={event} />
            <SignedUpSection event={event} counts={counts} past={past} />
            <PlaceFact label={t('events.page.meeting')} place={placeOfRow(event, 'meetingPoint')} value={meeting} />
            {facts.map((f) => (
              <Fact key={f.label} label={f.label} value={f.value.trim()} />
            ))}
            <PlaceFact label={t('events.page.destination')} place={placeOfRow(event, 'destination')} />
            <AsideSection>{actions}</AsideSection>
            <ShareSection content={share} />
          </Aside>
        }
      />
      {more.length > 0 ? (
        <SectionContainer rule innerStyle={{ paddingVertical: clamp(56, 7, 104, width), gap: 32 }}>
          <View style={styles.moreHead}>
            <Headline line1={t('events.page.nextOutingsTitle')} line2={t('events.page.nextOutingsTitleAccent')} size="band" />
            <BackLink href="/sortides" label={t('sortides.allLink')} tone="paper" />
          </View>
          <Grid gap={clamp(16, 2, 24, width)} rowGap={32}>
            {more.map((e) => (
              <PhotoCardCell key={e.id}>
                <PhotoCard
                  href={`/events/${e.id}`}
                  title={e.title}
                  image={coverUrl(e.cover_path)}
                  focus={focusFor(e.cover_focus, e.cover_path)}
                  badge={shortDate(e.starts_at, lang, nowYear)}
                  eyebrow={[e.discipline ? t(`events.page.disciplines.${e.discipline}`, { defaultValue: e.discipline }) : t(`events.types.${e.type}`), placeOf(e)].filter(Boolean).join(' · ')}
                  aspect={4 / 3}
                  titleSize={28}
                />
              </PhotoCardCell>
            ))}
          </Grid>
        </SectionContainer>
      ) : null}
    </>
  );
}

/** Meeting or event: ink hero (photo with date tab, or a big outlined date), body and aside. */
export function GatheringDetail({ event, past, lang, actions, extras, organizer, share, more, counts }: Common) {
  const { t } = useTranslation();
  const width = useViewportWidth();
  const nowYear = useNowYear();
  const meeting = event.type === 'meeting';
  const cover = coverUrl(event.cover_path);
  const d = dayParts(event.starts_at, lang);
  const [titleA, titleB] = splitTitle(event.title);
  const wide = useWide();
  const mediaHeight = clamp(pageTop.heroMediaHeight[0], pageTop.heroMediaHeight[1], pageTop.heroMediaHeight[2], width);
  const back = past ? { href: '/esdeveniments', label: t('nav.events') } : { href: '/calendari', label: t('nav.calendar') };
  const membersOnly = !event.is_public;

  return (
    <>
      <PageHero
        image={null}
        title={{ line1: titleA, line2: titleB || undefined }}
        top={<BackLink href={back.href} label={back.label} />}
        eyebrow={
          <View style={styles.chips}>
            <Chip label={t(`events.types.${event.type}`)} kind={meeting ? 'mustardOutline' : 'mustard'} size="md" />
            <Chip label={t(membersOnly ? 'events.page.forMembers' : 'events.page.openToAll')} kind="outlineLight" size="md" />
          </View>
        }
        aside={
          cover ? (
            // Covers are often posters with their own text: beside the title, never behind it.
            <View style={[styles.coverBox, wide ? { height: mediaHeight, width: Math.round((mediaHeight * 4) / 3) } : { height: mediaHeight, width: '100%' }]}>
              <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
              <View style={styles.dateTab}>
                <Text style={styles.dateTabDay}>{d.day}</Text>
                <MonoLabel size={11}>{d.month}</MonoLabel>
              </View>
            </View>
          ) : (
            <NoPhotoDate event={event} lang={lang} />
          )
        }
      >
        <MonoLabel size={13} tone="mustardLight">
          {formatEventDate(event.starts_at, event.ends_at, lang, nowYear)}
        </MonoLabel>
      </PageHero>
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
            {organizer}
            <DateBox event={event} lang={lang} />
            <TimeFact event={event} />
            <SignedUpSection event={event} counts={counts} past={past} />
            <PlaceFact label={t('events.page.location')} place={placeOfRow(event, 'location')} />
            <AsideSection>{actions}</AsideSection>
            <ShareSection content={share} />
          </Aside>
        }
      />
      {more.length > 0 ? (
        <SectionContainer rule innerStyle={{ paddingVertical: clamp(56, 7, 104, width), gap: 24 }}>
          <View style={styles.moreHead}>
            <Headline line1={t('events.page.nextGatheringsTitle')} line2={t('events.page.nextGatheringsTitleAccent')} size="band" />
            <BackLink href="/esdeveniments" label={t('events.page.allGatherings')} tone="paper" />
          </View>
          <View style={{ borderTopWidth: 2, borderTopColor: colors.ink }}>
            {more.map((e) => (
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
  gearGroup: { gap: 4, marginBottom: 12 },
  gearGroupTitle: { fontFamily: fonts.bodySemiBold, fontSize: 15, lineHeight: 20, color: colors.ink, marginTop: 4 },
  gearBody: { flex: 1, minWidth: 0, gap: 4 },
  gearText: { fontFamily: fonts.body, fontSize: 17, lineHeight: 24, color: colors.ink },
  planList: { borderTopWidth: 2, borderTopColor: colors.ink },
  planRow: { flexDirection: 'row', alignItems: 'baseline', gap: 24, paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: colors.ink },
  planTime: { width: 96, fontFamily: fonts.display, fontSize: 32, lineHeight: 34, color: colors.ink, textTransform: 'uppercase' },
  planText: { flex: 1, minWidth: 0, fontFamily: fonts.body, fontSize: 18, lineHeight: 25, color: colors.ink },
  placesHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 },
  placesCount: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, color: colors.ink },
  track: { height: 8, backgroundColor: colors.placeholder },
  bar: { height: 8, backgroundColor: colors.ink },
  moreHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 24 },
  coverBox: { backgroundColor: colors.ink2, borderRadius: radius.media, overflow: 'hidden' },
  dateTab: { position: 'absolute', top: 0, right: 0, borderBottomLeftRadius: radius.card, backgroundColor: colors.mustard, paddingVertical: 14, paddingHorizontal: 18, alignItems: 'center' },
  dateTabDay: { fontFamily: fonts.display, fontSize: 56, lineHeight: 50, color: colors.ink },
  noPhoto: { flexDirection: 'row', alignItems: 'flex-end', gap: 24 },
  bigDate: { borderWidth: 1, borderColor: colors.paper, borderRadius: radius.panel, paddingVertical: 14, paddingHorizontal: 22, alignItems: 'center', gap: 10 },
  bigDateDay: { fontFamily: fonts.display, color: colors.paper },
});
