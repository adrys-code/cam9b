import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { coverUrl, listPast, listUpcoming } from '@/events/api';
import { shortDate } from '@/events/dates';
import { MonthGroups } from '@/events/MonthGroups';
import { isOuting } from '@/events/types';
import { useNowYear } from '@/events/useNowYear';
import { useLoader } from '@/lib/useLoader';
import { useViewportWidth } from '@/public/useWide';
import { listReports } from '@/sortides/api';
import { clamp, colors, fonts } from '@/theme/tokens';
import { ButtonLink } from '@/ui/ButtonLink';
import { Headline } from '@/ui/Headline';
import { MonoLabel } from '@/ui/MonoLabel';
import { PhotoCard } from '@/ui/PhotoCard';
import { Page } from '@/ui/Screen';
import { Cell, Grid, SectionContainer } from '@/ui/Section';

// The API functions already respect RLS: members-only meetings come back only for members.
const fetchUpcoming = () => listUpcoming(50);
const fetchPast = () => listPast(50);
const fetchReports = () => listReports({ kind: 'events' });

/** /esdeveniments: club events and meetings (no outings): what's coming, then what we did. */
export default function EventsScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'es' ? 'es' : 'ca';
  const width = useViewportWidth();
  const nowYear = useNowYear();
  const { data: upcoming } = useLoader(fetchUpcoming);
  const { data: past } = useLoader(fetchPast);
  const { data: reports } = useLoader(fetchReports);

  const coming = (upcoming ?? []).filter((e) => !isOuting(e.type));
  const done = (past ?? []).filter((e) => !isOuting(e.type));
  const reportOf = new Map((reports ?? []).map((r) => [r.eventId, r]));

  return (
    <Page>
      <SectionContainer innerStyle={{ paddingTop: clamp(48, 7, 104, width), paddingBottom: 32, gap: 20 }}>
        <MonoLabel em={0.16}>{t('esdeveniments.label')}</MonoLabel>
        <Headline line1={t('esdeveniments.title')} line2={t('esdeveniments.titleAccent')} size="page" level={1} />
      </SectionContainer>

      <SectionContainer innerStyle={{ paddingBottom: clamp(56, 7, 104, width) }}>
        {upcoming === undefined ? (
          <MonoLabel tone="muted">{t('common.loading')}</MonoLabel>
        ) : coming.length === 0 ? (
          <View style={{ borderTopWidth: 2, borderTopColor: colors.ink, paddingVertical: 56 }}>
            <Text style={{ fontFamily: fonts.serifItalic, fontSize: 36, lineHeight: 42, color: colors.ink }}>{t('esdeveniments.empty')}</Text>
          </View>
        ) : (
          <MonthGroups events={coming} lang={lang} />
        )}
      </SectionContainer>

      {done.length > 0 ? (
        <SectionContainer style={{ borderTopWidth: 1, borderTopColor: colors.ink }} innerStyle={{ paddingVertical: clamp(56, 7, 104, width), gap: 32 }}>
          <Headline line1={t('esdeveniments.moreTitle')} line2={t('esdeveniments.moreTitleAccent')} size="band" />
          <Grid gap={clamp(16, 2, 24, width)} rowGap={clamp(24, 3, 40, width)}>
            {done.map((e) => {
              const report = reportOf.get(e.id);
              return (
                <Cell key={e.id} basis={320} style={{ maxWidth: 560 }}>
                  <PhotoCard
                    href={report ? `/sortides/${e.id}` : `/events/${e.id}`}
                    title={e.title}
                    image={report?.cover ?? coverUrl(e.cover_path)}
                    badge={shortDate(e.starts_at, lang, nowYear)}
                    eyebrow={t(`events.types.${e.type}`)}
                  />
                </Cell>
              );
            })}
          </Grid>
        </SectionContainer>
      ) : null}

      <SectionContainer style={{ backgroundColor: colors.ink }} innerStyle={{ paddingVertical: clamp(56, 7, 96, width), flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 32 }}>
        <Headline line1={t('esdeveniments.calendarTitle')} line2={t('esdeveniments.calendarTitleAccent')} tone="ink" size="band" />
        <ButtonLink href="/calendari" label={`${t('nav.calendar')} →`} variant="paper" />
      </SectionContainer>
    </Page>
  );
}
