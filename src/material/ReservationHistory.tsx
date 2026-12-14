import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { utcToMadridParts } from '@/events/dates';
import { useLoader } from '@/lib/useLoader';
import { colors, fonts, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { SegmentedChoice } from '@/ui/Choice';
import { Chip } from '@/ui/Chip';
import { toLang, type Lang } from '@/ui/dateFormat';
import { Body, Notice } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

import { GearError, listReservationHistory, type HistoryPage } from './api';
import { MemberLine } from './MemberLine';
import type { GearItem, GearReservation } from './types';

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

type Filters = { itemId: string | null; name: string };

type Props = {
  /** Every item (archived too) for the item filter. */
  items: GearItem[];
  /** Bump to fetch again (after a return or cancellation elsewhere on the page). */
  refreshKey: number;
};

/**
 * Admin: finished reservations (returned and cancelled), newest first, 20 at a time, filtered by
 * item and by part of the member's name.
 */
export function ReservationHistory({ items, refreshKey }: Props) {
  const { t, i18n } = useTranslation();
  const lang = toLang(i18n.language);
  const [filters, setFilters] = useState<Filters>({ itemId: null, name: '' });
  const [nameDraft, setNameDraft] = useState('');
  const fetchFirst = useMemo(() => {
    void refreshKey; // a new key means a new fetcher, so useLoader fetches again
    return () => listReservationHistory({ offset: 0, limit: HISTORY_PAGE, ...filters });
  }, [filters, refreshKey]);
  const { data: first } = useLoader<HistoryPage>(fetchFirst);
  // Later pages belong to the first page's fetcher: new filters or a refresh drop them.
  const [more, setMore] = useState<{ owner: typeof fetchFirst; page: HistoryPage } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const extra = more && more.owner === fetchFirst ? more.page : null;
  const rows = first ? [...first.rows, ...(extra?.rows ?? [])] : null;
  const hasMore = extra ? extra.hasMore : !!first?.hasMore;
  const filtered = filters.itemId !== null || filters.name !== '';

  const loadMore = async () => {
    if (!rows) return;
    setLoadingMore(true);
    setErrorKey(null);
    try {
      const page = await listReservationHistory({ offset: rows.length, limit: HISTORY_PAGE, ...filters });
      setMore({ owner: fetchFirst, page: { rows: [...(extra?.rows ?? []), ...page.rows], hasMore: page.hasMore } });
    } catch (e) {
      setErrorKey(e instanceof GearError ? e.key : 'common.error');
    } finally {
      setLoadingMore(false);
    }
  };

  const itemOptions = [
    { value: '', label: t('material.admin.history.allItems') },
    ...items.map((item) => ({ value: item.id, label: item.name })),
  ];

  return (
    <View style={styles.root} testID="reservation-history">
      <View style={styles.filters}>
        <SegmentedChoice
          label={t('material.admin.history.item')}
          inline
          options={itemOptions}
          value={filters.itemId ?? ''}
          onChange={(v) => setFilters({ ...filters, itemId: v || null })}
        />
        <View style={styles.search}>
          <View style={styles.searchField}>
            <TextField
              label={t('material.admin.history.search')}
              value={nameDraft}
              onChangeText={setNameDraft}
              onSubmitEditing={() => setFilters({ ...filters, name: nameDraft.trim() })}
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>
          <Button
            label={t('material.admin.history.searchButton')}
            variant="outline"
            onPress={() => setFilters({ ...filters, name: nameDraft.trim() })}
          />
        </View>
      </View>

      {rows && rows.length === 0 ? (
        <Body style={styles.sub}>{t(filtered ? 'material.admin.history.noMatch' : 'material.admin.history.none')}</Body>
      ) : null}
      {rows?.map((r) => (
        <HistoryRow key={r.id} r={r} lang={lang} />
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

function HistoryRow({ r, lang }: { r: GearReservation; lang: Lang }) {
  const { t } = useTranslation();
  const returned = r.status === 'returned';
  return (
    <View testID={`history-row-${r.id}`} style={styles.row}>
      <View style={styles.header}>
        <MemberLine name={r.member_name} avatarPath={r.member_avatar_path} avatarTestID={`avatar-history-${r.id}`}>
          <Body style={styles.name}>{r.member_name ?? '—'}</Body>
        </MemberLine>
        <Chip label={t(`material.admin.status.${r.status}`)} kind={returned ? 'success' : 'outline'} />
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
  filters: { gap: space.sm },
  search: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: space.sm },
  searchField: { flexGrow: 1, flexBasis: 220, minWidth: 0 },
  row: { gap: space.xs, borderTopWidth: 1, borderTopColor: colors.hairline, paddingVertical: space.sm },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  name: { fontFamily: fonts.bodySemiBold },
  sub: { color: colors.sub },
  incident: { fontFamily: fonts.bodySemiBold },
  more: { alignItems: 'flex-start' },
});
