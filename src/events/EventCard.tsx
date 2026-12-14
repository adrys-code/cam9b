import { Link, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, space } from '@/theme/tokens';
import { coverUrl } from './api';
import { formatEventDate } from './dates';
import { useNowYear } from './useNowYear';
import { isOuting, type EventRow, type EventType } from './types';

function badgeColors(type: EventType): { bg: string; fg: string } {
  if (isOuting(type)) return { bg: colors.accent, fg: colors.onAccent };
  if (type === 'meeting') return { bg: colors.primary, fg: colors.onPrimary };
  return { bg: colors.tint, fg: colors.primary };
}

/** Summary of an event linking to its page. `past` renders it lighter (month view). */
export function EventCard({ event, past = false }: { event: EventRow; past?: boolean }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'es' ? 'es' : 'ca';
  const nowYear = useNowYear();
  const cover = coverUrl(event.cover_path);
  const place = event.destination || event.location;
  const badge = badgeColors(event.type);
  return (
    <Link href={`/events/${event.id}` as Href} asChild>
      <Pressable accessibilityRole="link" style={past ? styles.cardPast : styles.card}>
        {cover ? <Image source={{ uri: cover }} style={styles.cover} accessibilityIgnoresInvertColors /> : null}
        <View style={styles.body}>
          <View style={[styles.badge, { backgroundColor: badge.bg }]}>
            <Text style={[styles.badgeText, { color: badge.fg }]}>{t(`events.types.${event.type}`)}</Text>
          </View>
          <Text style={styles.title} numberOfLines={2}>
            {event.title}
          </Text>
          <Text style={styles.meta}>{formatEventDate(event.starts_at, event.ends_at, lang, nowYear)}</Text>
          {place ? <Text style={styles.meta} numberOfLines={1}>{place}</Text> : null}
        </View>
      </Pressable>
    </Link>
  );
}

const card = {
  flexDirection: 'row',
  gap: space.md,
  padding: space.md,
  backgroundColor: colors.surface,
  borderColor: colors.border,
  borderWidth: 1,
  borderRadius: radius.md,
} as const;

const styles = StyleSheet.create({
  card,
  cardPast: { ...card, opacity: 0.55 },
  cover: { width: 88, height: 88, borderRadius: radius.sm, backgroundColor: colors.tint },
  body: { flex: 1, gap: 4 },
  badge: { alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 2 },
  badgeText: { fontFamily: fonts.bodySemiBold, fontSize: 12 },
  title: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 25, color: colors.body },
  meta: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.sub },
});
