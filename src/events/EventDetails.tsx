import { useTranslation } from 'react-i18next';
import { Image, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, space } from '@/theme/tokens';
import { Body, Title } from '@/ui/Text';

import { coverUrl } from './api';
import { formatEventDate } from './dates';
import { useNowYear } from './useNowYear';
import { isOuting, type EventCounts, type EventRow } from './types';

type Props = { event: EventRow; counts: EventCounts; lang: 'ca' | 'es' };

export function EventDetails({ event, counts, lang }: Props) {
  const { t } = useTranslation();
  const nowYear = useNowYear();
  const cover = coverUrl(event.cover_path);
  const outing = isOuting(event.type);
  const full = outing && event.max_places !== null && counts.accepted >= event.max_places;

  const rows: { label: string; value: string }[] = [
    { label: t('events.page.location'), value: event.location },
    { label: t('events.page.destination'), value: event.destination },
    { label: t('events.page.meetingPoint'), value: event.meeting_point },
    { label: t('events.page.gear'), value: event.gear },
    { label: t('events.page.difficulty'), value: event.difficulty ? t(`events.difficulty.${event.difficulty}`, { defaultValue: event.difficulty }) : '' },
    {
      label: t('events.page.discipline'),
      value: event.discipline ? t(`events.page.disciplines.${event.discipline}`, { defaultValue: event.discipline }) : '',
    },
  ].filter((r) => r.value.trim().length > 0);

  let places: string | null = null;
  if (outing) {
    places =
      event.max_places !== null
        ? t('events.page.places', { accepted: counts.accepted, max: event.max_places })
        : t('events.page.signedUp', { count: counts.accepted });
  } else if (counts.going > 0) {
    places = t('events.page.goingCount', { count: counts.going });
  }

  return (
    <View style={styles.wrap}>
      {cover ? (
        <Image source={{ uri: cover }} style={styles.cover} resizeMode="cover" accessibilityIgnoresInvertColors />
      ) : null}
      <Text style={styles.badge}>{t(`events.types.${event.type}`)}</Text>
      <Title>{event.title}</Title>
      <Text style={styles.date}>{formatEventDate(event.starts_at, event.ends_at, lang, nowYear)}</Text>
      {rows.length > 0 ? (
        <View style={styles.rows}>
          {rows.map((r) => (
            <View key={r.label} style={styles.row}>
              <Text style={styles.rowLabel}>{r.label}</Text>
              <Text style={styles.rowValue}>{r.value}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {places ? (
        <View style={styles.placesRow}>
          <Text style={styles.places}>{places}</Text>
          {full ? <Text style={styles.waitlist}>{t('events.page.waitlist')}</Text> : null}
        </View>
      ) : null}
      {event.description.trim() ? <Body>{event.description}</Body> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  cover: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius.md, backgroundColor: colors.tint },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.tint,
    color: colors.primary,
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  date: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.accentText },
  rows: {
    gap: space.xs,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  rowLabel: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.sub, minWidth: 120 },
  rowValue: { fontFamily: fonts.body, fontSize: 15, color: colors.body, flexShrink: 1 },
  placesRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  places: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.primary },
  waitlist: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    color: colors.onAccent,
    backgroundColor: colors.accent,
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
});
