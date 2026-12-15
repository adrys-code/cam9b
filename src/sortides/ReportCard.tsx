import { useTranslation } from 'react-i18next';

import { shortDate } from '@/events/dates';
import { useNowYear } from '@/events/useNowYear';
import { PhotoCard } from '@/ui/PhotoCard';
import type { ReportSummary } from './api';
import { reportHref } from './routes';

/** Newest first, without mutating the input. */
export function sortNewestFirst(reports: ReportSummary[]): ReportSummary[] {
  return [...reports].sort((a, b) => b.startsAt.localeCompare(a.startsAt));
}

/** Archive card of a past outing or event with a crònica: photo, date badge, activity, title. */
export function ReportCard({ report, aspect, titleSize, href }: { report: ReportSummary; aspect?: number; titleSize?: number; href?: string }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'es' ? 'es' : 'ca';
  const nowYear = useNowYear();
  const eyebrow = report.discipline ? t(`events.page.disciplines.${report.discipline}`, { defaultValue: report.discipline }) : t(`events.types.${report.type}`);
  return (
    <PhotoCard
      href={href ?? reportHref(report.eventId, report.type)}
      title={report.title}
      image={report.cover}
      focus={report.coverFocus}
      badge={shortDate(report.startsAt, lang, nowYear)}
      eyebrow={eyebrow}
      aspect={aspect}
      titleSize={titleSize}
    />
  );
}
