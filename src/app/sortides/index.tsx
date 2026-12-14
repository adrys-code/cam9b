import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { useLoader } from '@/lib/useLoader';
import { useViewportWidth } from '@/public/useWide';
import { listReports } from '@/sortides/api';
import { FeaturedReport } from '@/sortides/FeaturedReport';
import { ReportCard, sortNewestFirst } from '@/sortides/ReportCard';
import { clamp, colors, fonts } from '@/theme/tokens';
import { ButtonLink } from '@/ui/ButtonLink';
import { SegmentedChoice } from '@/ui/Choice';
import { Headline } from '@/ui/Headline';
import { MonoLabel } from '@/ui/MonoLabel';
import { Page } from '@/ui/Screen';
import { Cell, Grid, SectionContainer } from '@/ui/Section';
import { StatsStrip } from '@/ui/StatsStrip';

/** /sortides: the archive of past outings (outings only; events have their own page). */
export default function SortidesScreen() {
  const { t } = useTranslation();
  const width = useViewportWidth();
  const fetchReports = useCallback(() => listReports({ kind: 'outings' }), []);
  const { data } = useLoader(fetchReports);
  const reports = data ? sortNewestFirst(data) : undefined;
  const [activity, setActivity] = useState<string>('all');

  const disciplines = [...new Set((reports ?? []).map((r) => r.discipline).filter((d): d is string => !!d))];
  const listed = (reports ?? []).filter((r) => activity === 'all' || r.discipline === activity);
  const [featured, ...rest] = listed;
  // Season totals: only what we can count (no km or elevation: we don't store them).
  const stats = reports
    ? [
        { label: t('sortides.totals.outings'), value: String(reports.length) },
        { label: t('sortides.totals.photos'), value: String(reports.reduce((n, r) => n + r.photoCount, 0)) },
      ]
    : [];

  return (
    <Page>
      <SectionContainer innerStyle={{ paddingTop: clamp(48, 7, 104, width), paddingBottom: 40, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 32 }}>
        <Cell basis={320} testID="sortides-title" style={{ gap: 20 }}>
          <MonoLabel em={0.16}>{t('sortides.label')}</MonoLabel>
          <Headline line1={t('sortides.archiveTitle')} line2={t('sortides.archiveTitleAccent')} size="page" level={1} />
        </Cell>
        <ButtonLink href="/calendari" label={`${t('public.ctaOutings')} →`} variant="primary" />
      </SectionContainer>
      <StatsStrip stats={stats} size="lg" />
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
        {featured ? <FeaturedReport report={featured} /> : null}
        <Grid gap={clamp(16, 2, 24, width)} rowGap={clamp(24, 3, 40, width)}>
          {rest.map((r) => (
            <Cell key={r.eventId} basis={320} style={{ maxWidth: 560 }}>
              <ReportCard report={r} />
            </Cell>
          ))}
        </Grid>
      </SectionContainer>
    </Page>
  );
}
