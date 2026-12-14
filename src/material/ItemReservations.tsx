import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { colors, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { SegmentedChoice } from '@/ui/Choice';
import { toLang } from '@/ui/dateFormat';
import { Body, Notice } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

import { listItemReservations } from './api';
import { HISTORY_PAGE, ReservationRow, useReservationPages } from './ReservationHistory';
import { matches } from './search';
import type { GearItem } from './types';

type Props = {
  /** Every item, archived ones too. */
  items: GearItem[];
  /** The chosen item's id (from `?item=`), or null. */
  itemId: string | null;
  onItemChange: (id: string) => void;
  /** Today's Madrid date (YYYY-MM-DD) to mark overdue loans, or null before hydration. */
  today: string | null;
  /** Bump to fetch again (after a pickup, return or cancellation elsewhere on the page). */
  refreshKey: number;
};

/** Most suggestions shown at once: a short list, never a wall of pills. */
export const MAX_SUGGESTIONS = 7;

/**
 * Admin "Per material": pick an item (type to get up to seven suggestions, archived included) and see every reservation
 * it ever had, open and past, newest first, 20 at a time: who had the helmet before it came back cracked.
 */
export function ItemReservations({ items, itemId, onItemChange, today, refreshKey }: Props) {
  const { t, i18n } = useTranslation();
  const lang = toLang(i18n.language);
  const [search, setSearch] = useState('');
  const chosen = items.find((item) => item.id === itemId) ?? null;
  const chosenId = chosen?.id ?? null;
  const fetchPage = useMemo(() => {
    void refreshKey; // a new key means a new fetcher, so the first page is fetched again
    return chosenId ? (offset: number) => listItemReservations({ itemId: chosenId, offset, limit: HISTORY_PAGE }) : null;
  }, [chosenId, refreshKey]);
  const { rows, hasMore, loadMore, loadingMore, errorKey } = useReservationPages(fetchPage);

  // Suggestions only once something is typed; the chosen item's pill stays, first, whatever the search.
  const typed = search.trim() !== '';
  const suggested = typed ? items.filter((item) => item.id !== chosenId && matches(item.name, search)) : [];
  const options = [...(chosen ? [chosen] : []), ...suggested]
    .slice(0, MAX_SUGGESTIONS)
    .map((item) => ({
      value: item.id,
      label: item.archived ? t('material.admin.byItem.archivedOption', { name: item.name }) : item.name,
    }));

  return (
    <View style={styles.root} testID="item-reservations">
      <View style={styles.searchField}>
        <TextField
          label={t('material.admin.byItem.search')}
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
          autoCapitalize="none"
          autoCorrect={false}
        />
      </View>
      {options.length > 0 ? (
        <SegmentedChoice
          label={t('material.admin.byItem.item')}
          options={options}
          value={chosenId ?? ''}
          onChange={(id) => {
            setSearch('');
            onItemChange(id);
          }}
        />
      ) : null}
      {typed && suggested.length === 0 ? <Body style={styles.sub}>{t('material.admin.byItem.noItemMatch')}</Body> : null}

      {chosen ? null : <Body style={styles.sub}>{t('material.admin.byItem.pick')}</Body>}
      {chosen && rows && rows.length === 0 ? <Body style={styles.sub}>{t('material.admin.byItem.none')}</Body> : null}
      {rows?.map((r) => (
        <ReservationRow
          key={r.id}
          r={r}
          lang={lang}
          today={today}
          testID={`item-reservation-${r.id}`}
          avatarTestID={`avatar-item-${r.id}`}
        />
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

const styles = StyleSheet.create({
  root: { gap: space.sm },
  searchField: { maxWidth: 360 },
  sub: { color: colors.sub },
  more: { alignItems: 'flex-start' },
});
