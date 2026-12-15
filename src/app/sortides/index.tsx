import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { listPastOutings } from '@/events/api';
import { useLoader } from '@/lib/useLoader';
import { useViewportWidth } from '@/public/useWide';
import { listReports } from '@/sortides/api';
import { buildArchive, groupByYear, yearOf } from '@/sortides/archive';
import { FeaturedReport } from '@/sortides/FeaturedReport';
import { PlacesMap } from '@/sortides/PlacesMap';
import { ReportCard } from '@/sortides/ReportCard';
import { clamp, colors, fonts } from '@/theme/tokens';
import { ButtonLink } from '@/ui/ButtonLink';
import { SegmentedChoice } from '@/ui/Choice';
import { PageHeader } from '@/ui/PageTop';
import { MonoLabel } from '@/ui/MonoLabel';
import { Page } from '@/ui/Screen';
import { Grid, PhotoCardCell, SectionContainer } from '@/ui/Section';
import { StatsStrip } from '@/ui/StatsStrip';

/** /sortides: the archive of past outings (outings only; events have their own page). */
export default function SortidesScreen() {
  const { t } = useTranslation();
  const width = useViewportWidth();
  const fetchReports = useCallback(() => listReports({ kind: 'outings' }), []);
  const { data } = useLoader(fetchReports);
  const { data: past } = useLoader(listPastOutings);
  // Every past outing: the crònicas, and the outings that do not have one yet.
  const reports = data ? buildArchive(data, past ?? []) : undefined;
  const [activity, setActivity] = useState<string>('all');

  const disciplines = [...new Set((reports ?? []).map((r) => r.discipline).filter((d): d is string => !!d))];
  const listed = (reports ?? []).filter((r) => activity === 'all' || r.discipline === activity);
  // Year by year; the newest crònica leads its year as the big card.
  const featured = listed.find((r) => r.hasReport);
  const years = groupByYear(listed);
  // Totals: only what we can count (no km or elevation: we don't store them).
  const first = reports && reports.length > 0 ? yearOf(reports[reports.length - 1].startsAt) : null;
  const stats = reports
    ? [{ label: t('sortides.totals.outings'), value: String(reports.length) }, ...(first ? [{ label: t('sortides.totals.since'), value: first }] : [])]
    : [];

  return (
    <Page>
      <PageHeader
        testID="sortides-title"
        eyebrow={t('sortides.label')}
        title={{ line1: t('sortides.archiveTitle'), line2: t('sortides.archiveTitleAccent') }}
        action={<ButtonLink href="/calendari" label={`${t('public.ctaOutings')} →`} variant="primary" />}
      />
      <StatsStrip stats={stats} size="lg" />
      <PlacesMap reportIds={data?.map((r) => r.eventId)} />
      {disciplines.length > 0 ? (
        <SectionContainer innerStyle={{ paddingVertical: 20 }}>
          <SegmentedChoice
            inline
            label={t('sortides.activity')}
            value={activity}
            onChange={setActivity}
            options={[{ value: 'all', label: t('sortides.allActivities') }, ...disciplines.map((d) => ({ value: d, label: t(`events.page.disciplines.${d}`, { defaultValue: d }) }))]}
          />
        </SectionContainer>
      ) : null}
      <SectionContainer innerStyle={{ paddingTop: 12, paddingBottom: clamp(80, 10, 140, width) }}>
        {reports === undefined ? <MonoLabel tone="muted">{t('common.loading')}</MonoLabel> : null}
        {reports && listed.length === 0 ? (
          <Text style={{ fontFamily: fonts.serifItalic, fontSize: 36, lineHeight: 42, color: colors.ink, paddingVertical: 56 }}>{t('sortides.empty')}</Text>
        ) : null}
        {years.map((g) => (
          <View key={g.year} style={styles.year}>
            <View
              style={styles.yearHead}
              accessible
              accessibilityRole="header"
              aria-level={2}
              accessibilityLabel={`${g.year} · ${t('sortides.yearCount', { count: g.items.length })}`}
            >
              <Text style={styles.yearTitle}>{g.year}</Text>
              <MonoLabel tone="muted">{t('sortides.yearCount', { count: g.items.length })}</MonoLabel>
            </View>
            {featured && g.items.includes(featured) ? <FeaturedReport report={featured} /> : null}
            <Grid gap={clamp(16, 2, 24, width)} rowGap={clamp(24, 3, 40, width)}>
              {g.items.filter((r) => r !== featured).map((r) => (
                <PhotoCardCell key={r.eventId}>
                  <ReportCard report={r} href={r.href} />
                </PhotoCardCell>
              ))}
            </Grid>
          </View>
        ))}
      </SectionContainer>
    </Page>
  );
}

const styles = StyleSheet.create({
  year: { gap: 24, marginTop: 40 },
  yearHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 16, paddingBottom: 12, borderBottomWidth: 2, borderBottomColor: colors.ink },
  yearTitle: { fontFamily: fonts.serifItalic, fontSize: 44, lineHeight: 46, color: colors.ink },
});
