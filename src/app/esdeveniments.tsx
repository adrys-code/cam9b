import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { coverUrl, listPast, listUpcoming } from '@/events/api';
import { focusFor } from '@/events/coverFocus';
import { shortDate } from '@/events/dates';
import { MonthGroups } from '@/events/MonthGroups';
import { isOuting } from '@/events/types';
import { useNowYear } from '@/events/useNowYear';
import { useLoader } from '@/lib/useLoader';
import { useViewportWidth } from '@/public/useWide';
import { listReports } from '@/sortides/api';
import { eventHref } from '@/sortides/routes';
import { clamp, colors, fonts } from '@/theme/tokens';
import { ButtonLink } from '@/ui/ButtonLink';
import { MonoLabel } from '@/ui/MonoLabel';
import { PhotoCard } from '@/ui/PhotoCard';
import { Page } from '@/ui/Screen';
import { Grid, PhotoCardCell, SectionContainer } from '@/ui/Section';
import { EditablePageHeader } from '@/sections/EditablePageHeader';
import { EditableSection, useSectionContent } from '@/sections/EditableSection';
import { buttonsFor, SectionIntro, SectionPhotos, SectionBand } from '@/sections/parts';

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
  const reportIds = reports ? new Set(reportOf.keys()) : undefined;
  // The calendar band draws its rule only under a paper neighbour (`ruleAfter`).
  const doneBg = useSectionContent('esdeveniments/fets').bg;

  return (
    <Page>
      <EditablePageHeader address="esdeveniments/capcalera" />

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
        <EditableSection address="esdeveniments/fets">
          {(c) => (
            <SectionBand c={c} rule innerStyle={{ paddingVertical: clamp(56, 7, 104, width), gap: 32 }}>
              <SectionIntro c={c} />
              <Grid gap={clamp(16, 2, 24, width)} rowGap={clamp(24, 3, 40, width)}>
                {done.map((e) => {
                  const report = reportOf.get(e.id);
                  return (
                    <PhotoCardCell key={e.id}>
                      <PhotoCard
                        href={eventHref(e, reportIds)}
                        title={e.title}
                        image={report?.cover ?? coverUrl(e.cover_path)}
                        focus={report ? report.coverFocus : focusFor(e.cover_focus, e.cover_path)}
                        badge={shortDate(e.starts_at, lang, nowYear)}
                        eyebrow={t(`events.types.${e.type}`)}
                      />
                    </PhotoCardCell>
                  );
                })}
              </Grid>
            </SectionBand>
          )}
        </EditableSection>
      ) : null}

      {/* A paper section by default, never an ink band straight on the ink footer (`last` adds a gap if an admin picks one). */}
      <EditableSection address="esdeveniments/calendari" last>
        {(c) => (
          <SectionBand c={c} rule above={done.length > 0 ? doneBg : undefined} innerStyle={{ paddingVertical: clamp(56, 7, 96, width), flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 32 }}>
            <SectionIntro c={c} />
            <SectionPhotos c={c} style={{ maxWidth: 420 }} />
            <ButtonLink href="/calendari" label={`${t('nav.calendar')} →`} variant={buttonsFor(c.tone)[1]} />
          </SectionBand>
        )}
      </EditableSection>
    </Page>
  );
}
