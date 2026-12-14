import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleSheet, Text, View, type DimensionValue } from 'react-native';

import { formatEventDate } from '@/events/dates';
import { useNowYear } from '@/events/useNowYear';
import { colors, fonts, radius } from '@/theme/tokens';
import type { ReportSummary } from './api';

/** Newest first, without mutating the input. */
export function sortNewestFirst(reports: ReportSummary[]): ReportSummary[] {
  return [...reports].sort((a, b) => b.startsAt.localeCompare(a.startsAt));
}

export function ReportCard({ report, width = '100%' }: { report: ReportSummary; width?: DimensionValue }) {
  const { i18n } = useTranslation();
  const lang = i18n.language === 'es' ? 'es' : 'ca';
  const nowYear = useNowYear();
  return (
    <Link href={`/sortides/${report.eventId}`} asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={report.title} style={{ ...styles.card, width }}>
        {report.cover ? (
          <Image source={{ uri: report.cover }} style={styles.image} accessibilityIgnoresInvertColors />
        ) : (
          <View style={[styles.image, styles.placeholder]} />
        )}
        <View style={styles.text}>
          <Text style={styles.title}>{report.title}</Text>
          <Text style={styles.date}>{formatEventDate(report.startsAt, null, lang, nowYear)}</Text>
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, overflow: 'hidden' },
  image: { width: '100%', aspectRatio: 4 / 3, resizeMode: 'cover' },
  placeholder: { backgroundColor: colors.tint },
  text: { padding: 16, gap: 4 },
  title: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 25, color: colors.body },
  date: { fontFamily: fonts.body, fontSize: 14, color: colors.sub },
});
