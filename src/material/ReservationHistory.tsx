import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { utcToMadridParts } from '@/events/dates';
import { useLoader } from '@/lib/useLoader';
import { colors, fonts, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Chip, type ChipKind } from '@/ui/Chip';
import { toLang, type Lang } from '@/ui/dateFormat';
import { Body, Notice } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

import { GearError, isOverdue, listReservationHistory, type HistoryPage } from './api';
import { MemberLine } from './MemberLine';
import type { GearReservation, GearStatus } from './types';

export const HISTORY_PAGE = 20;

const LOCALES: Record<Lang, string> = { ca: 'ca-ES', es: 'es-ES' };
const formatter = (withYear: boolean) => ({
  ca: new Intl.DateTimeFormat(LOCALES.ca, { day: 'numeric', month: 'short', ...(withYear && { year: 'numeric' }), timeZone: 'UTC' }),
  es: new Intl.DateTimeFormat(LOCALES.es, { day: 'numeric', month: 'short', ...(withYear && { year: 'numeric' }), timeZone: 'UTC' }),
});
const withYear = formatter(true);
const noYear = formatter(false);
const utc = (day: string) => new Date(`${day}T00:00:00Z`);

/** "27 de des. del 2026" / "27 dic 2026" (plain days, in UTC so they never shift). */
const formatDay = (day: string, lang: Lang) => withYear[lang].format(utc(day));

/** "25 de des. → 27 de des. del 2026": the year once when both days share it; one day alone. */
function periodLabel(from: string, to: string, lang: Lang): string {
  if (from === to) return formatDay(from, lang);
  const start =
    from.slice(0, 4) === to.slice(0, 4) ? noYear[lang].format(utc(from)) : formatDay(from, lang);
  return `${start} → ${formatDay(to, lang)}`;
}

const noPage = () => Promise.resolve(null);

/**
 * Pages of reservations, `HISTORY_PAGE` at a time: the first page comes from `fetchPage(0)`, later
 * ones are appended by `loadMore`. A new `fetchPage` (new filters, a refresh) starts over. Pass a
 * memoised fetcher, or null to fetch nothing yet.
 */
export function useReservationPages(fetchPage: ((offset: number) => Promise<HistoryPage>) | null) {
  const fetchFirst = useMemo(() => (fetchPage ? () => fetchPage(0) : noPage), [fetchPage]);
  const { data: first } = useLoader<HistoryPage | null>(fetchFirst);
  // Later pages belong to the first page's fetcher: new filters or a refresh drop them.
  const [more, setMore] = useState<{ owner: typeof fetchFirst; page: HistoryPage } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const extra = more && more.owner === fetchFirst ? more.page : null;
  const rows = first ? [...first.rows, ...(extra?.rows ?? [])] : null;
  const hasMore = extra ? extra.hasMore : !!first?.hasMore;

  const loadMore = async () => {
    if (!rows || !fetchPage) return;
    setLoadingMore(true);
    setErrorKey(null);
    try {
      const page = await fetchPage(rows.length);
      setMore({ owner: fetchFirst, page: { rows: [...(extra?.rows ?? []), ...page.rows], hasMore: page.hasMore } });
    } catch (e) {
      setErrorKey(e instanceof GearError ? e.key : 'common.error');
    } finally {
      setLoadingMore(false);
    }
  };

  return { rows, hasMore, loadMore, loadingMore, errorKey };
}



type Props = {
  /** Bump to fetch again (after a return or cancellation elsewhere on the page). */
  refreshKey: number;
};

/**
 * Admin: finished reservations (returned and cancelled), newest first, 20 at a time, filtered by
 * one search over item and member names.
 */
export function ReservationHistory({ refreshKey }: Props) {
  const { t, i18n } = useTranslation();
  const lang = toLang(i18n.language);
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const fetchPage = useMemo(() => {
    void refreshKey; // a new key means a new fetcher, so the first page is fetched again
    return (offset: number) => listReservationHistory({ offset, limit: HISTORY_PAGE, search });
  }, [search, refreshKey]);
  const { rows, hasMore, loadMore, loadingMore, errorKey } = useReservationPages(fetchPage);
  const filtered = search !== '';

  return (
    <View style={styles.root} testID="reservation-history">
      <View style={styles.search}>
        <View style={styles.searchField}>
          <TextField
            label={t('material.admin.history.search')}
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={() => setSearch(draft.trim())}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>
        <Button label={t('material.admin.history.searchButton')} variant="outline" onPress={() => setSearch(draft.trim())} />
      </View>

      {rows && rows.length === 0 ? (
        <Body style={styles.sub}>{t(filtered ? 'material.admin.history.noMatch' : 'material.admin.history.none')}</Body>
      ) : null}
      {rows?.map((r) => (
        <ReservationRow key={r.id} r={r} lang={lang} testID={`history-row-${r.id}`} avatarTestID={`avatar-history-${r.id}`} />
      ))}
      {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
      {hasMore ? (
        <View style={styles.more}>
          <Button label={t('material.admin.history.loadMore')} variant="outline" onPress={loadMore} loading={loadingMore} />
        </View>
      ) : null}
    </View>
  );
}

/** Status chips: done = success, out = ink, waiting = mustard, cancelled = outline. */
const STATUS_CHIP: Record<GearStatus, ChipKind> = {
  reserved: 'mustard',
  picked_up: 'ink',
  returned: 'success',
  cancelled: 'outline',
};

/**
 * One reservation between hairline rules: member, status chip (and "Vençuda" when still out after
 * its return date, given `today`), item and units, the period, the return day and the incident.
 */
export function ReservationRow({
  r,
  lang,
  testID,
  avatarTestID,
  today = null,
}: {
  r: GearReservation;
  lang: Lang;
  testID: string;
  avatarTestID: string;
  /** Today's Madrid date (YYYY-MM-DD) to mark overdue open reservations; null = never. */
  today?: string | null;
}) {
  const { t } = useTranslation();
  const returned = r.status === 'returned';
  const overdue = today !== null && isOverdue(r, today);
  return (
    <View testID={testID} style={styles.row}>
      <View style={styles.header}>
        <MemberLine name={r.member_name} avatarPath={r.member_avatar_path} avatarTestID={avatarTestID}>
          <Body style={styles.name}>{r.member_name ?? '—'}</Body>
        </MemberLine>
        <View style={styles.chips}>
          {overdue ? (
            <Notice tone="error" style={styles.incident}>
              {t('material.admin.open.overdue')}
            </Notice>
          ) : null}
          <Chip label={t(`material.admin.status.${r.status}`)} kind={STATUS_CHIP[r.status]} />
        </View>
      </View>
      <Body>
        {r.item_name} · {t('material.admin.units', { count: r.qty })}
      </Body>
      <Body style={styles.sub}>{periodLabel(r.pickup_date, r.return_date, lang)}</Body>
      {returned && r.returned_at ? (
        <Body style={styles.sub}>
          {t('material.admin.history.returnedOn', { date: formatDay(utcToMadridParts(r.returned_at).date, lang) })}
        </Body>
      ) : null}
      {r.incident ? (
        <Notice tone="error" style={styles.incident}>
          {t('material.admin.open.incidentShown', { text: r.incident })}
        </Notice>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.sm },
  search: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: space.sm },
  searchField: { flexGrow: 1, flexBasis: 220, minWidth: 0 },
  row: { gap: space.xs, borderTopWidth: 1, borderTopColor: colors.hairline, paddingVertical: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  name: { fontFamily: fonts.bodySemiBold },
  sub: { color: colors.sub },
  incident: { fontFamily: fonts.bodySemiBold },
  more: { alignItems: 'flex-start' },
});
