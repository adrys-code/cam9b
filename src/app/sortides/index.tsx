import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { listPastOutings, listUpcoming } from '@/events/api';
import { MonthGroups } from '@/events/MonthGroups';
import { isOuting } from '@/events/types';
import { useLoader } from '@/lib/useLoader';
import { useViewportWidth } from '@/public/useWide';
import { EditablePageHeader } from '@/sections/EditablePageHeader';
import { EditableSection, useSectionContent } from '@/sections/EditableSection';
import { DataPanel, SectionBand, SectionIntro } from '@/sections/parts';
import { listReports } from '@/sortides/api';
import { buildArchive, groupByYear, yearOf } from '@/sortides/archive';
import { FeaturedReport } from '@/sortides/FeaturedReport';
import { PlacesMap } from '@/sortides/PlacesMap';
import { ReportCard } from '@/sortides/ReportCard';
import { clamp, colors, fonts } from '@/theme/tokens';
import { SegmentedChoice } from '@/ui/Choice';
import { MonoLabel } from '@/ui/MonoLabel';
import { Page } from '@/ui/Screen';
import { Grid, PhotoCardCell } from '@/ui/Section';
import { StatsStrip } from '@/ui/StatsStrip';

// RLS decides what comes back: private outings only for members.
const fetchUpcoming = () => listUpcoming(50);

/** /sortides: the places map, the outings to come, then the ones we did (outings only; events have their own page). */
export default function SortidesScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'es' ? 'es' : 'ca';
  const width = useViewportWidth();
  const { data: upcoming } = useLoader(fetchUpcoming);
  const coming = (upcoming ?? []).filter((e) => isOuting(e.type));
  const fetchReports = useCallback(() => listReports({ kind: 'outings' }), []);
  const { data } = useLoader(fetchReports);
  const { data: past } = useLoader(listPastOutings);
  // Every past outing: the crònicas, and the outings that do not have one yet.
  const reports = data ? buildArchive(data, past ?? []) : undefined;
  const [activity, setActivity] = useState<string>('all');
  // Each band draws its rule only under a paper neighbour (`ruleAfter`).
  const headerBg = useSectionContent('sortides/capcalera').bg;
  const mapBg = useSectionContent('sortides/mapa').bg;
  const comingBg = useSectionContent('sortides/properes').bg;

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
      <EditablePageHeader address="sortides/capcalera" testID="sortides-title" />
      {/* Where we go and went, then what's coming, then what we did. */}
      <PlacesMap reportIds={data?.map((r) => r.eventId)} above={headerBg} />
      <EditableSection address="sortides/properes">
        {(c) => (
          <SectionBand c={c} rule above={mapBg} innerStyle={{ paddingVertical: clamp(56, 7, 104, width), gap: 32 }}>
            <SectionIntro c={c} />
            <DataPanel c={c}>
              {upcoming === undefined ? (
                <MonoLabel tone="muted">{t('common.loading')}</MonoLabel>
              ) : coming.length === 0 ? (
                <View style={{ borderTopWidth: 2, borderTopColor: colors.ink, paddingVertical: 40 }}>
                  <Text style={{ fontFamily: fonts.serifItalic, fontSize: 30, lineHeight: 36, color: colors.ink }}>{t('sortides.upcomingEmpty')}</Text>
                </View>
              ) : (
                <MonthGroups events={coming} lang={lang} />
              )}
            </DataPanel>
          </SectionBand>
        )}
      </EditableSection>
      <EditableSection address="sortides/fetes" last>
        {(c) => (
          <SectionBand c={c} rule above={comingBg} innerStyle={{ paddingTop: clamp(56, 7, 104, width), paddingBottom: clamp(80, 10, 140, width), gap: 32 }}>
            <SectionIntro c={c} />
            <DataPanel c={c}>
              <StatsStrip stats={stats} size="lg" />
              {disciplines.length > 0 ? (
                <View style={{ paddingVertical: 20 }}>
                  <SegmentedChoice
                    inline
                    label={t('sortides.activity')}
                    value={activity}
                    onChange={setActivity}
                    options={[{ value: 'all', label: t('sortides.allActivities') }, ...disciplines.map((d) => ({ value: d, label: t(`events.page.disciplines.${d}`, { defaultValue: d }) }))]}
                  />
                </View>
              ) : null}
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
            </DataPanel>
          </SectionBand>
        )}
      </EditableSection>
    </Page>
  );
}

const styles = StyleSheet.create({
  year: { gap: 24, marginTop: 40 },
  yearHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 16, paddingBottom: 12, borderBottomWidth: 2, borderBottomColor: colors.ink },
  yearTitle: { fontFamily: fonts.serifItalic, fontSize: 44, lineHeight: 46, color: colors.ink },
});
