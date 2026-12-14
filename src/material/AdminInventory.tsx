import { Fragment, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useViewportWidth } from '@/public/useWide';
import { colors, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { CARD_GAP, gridColumns, rowsOf } from '@/ui/cardGrid';
import { Body, Notice } from '@/ui/Text';
import { Toggle } from '@/ui/Toggle';

import { AdminItemCard } from './AdminItemCard';
import { archiveItem, createItem, GearError, updateItem } from './api';
import { ItemForm } from './ItemForm';
import { groupByItem, ItemHolders } from './ItemHolders';
import type { GearItem, GearItemInput, GearReservation } from './types';

/** The admin column (`Screen maxWidth`) and the smallest card: 4 per row there, 2 on phones. */
const MAX_WIDTH = 720;
const CARD_MIN = 150;

type Props = {
  /** Every item, archived ones too. */
  items: GearItem[];
  /** Open reservations (who has each item, units at the Masia); undefined while loading. */
  reservations: GearReservation[] | undefined;
  /** Today's Madrid date (YYYY-MM-DD), or null before hydration. */
  today: string | null;
  /** The admin's id (photo uploads go under it). */
  userId: string | undefined;
  onItemsChanged: () => void;
  /** "Veure reserves": the page opens "Per material" with this item. */
  onShowReservations: (itemId: string) => void;
};

/** The edit panel: an existing item's id, 'new' for the create form, or closed. */
type Editing = string | 'new' | null;

/**
 * Admin "Inventari": items as small cards (archived ones hidden until "Mostrar arxivats"), and one
 * panel at a time under a card's row with its form, who has it and archive / recover. "+ Nou article"
 * opens the same panel above the grid.
 */
export function AdminInventory({ items, reservations, today, userId, onItemsChanged, onShowReservations }: Props) {
  const { t } = useTranslation();
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<Editing>(null);
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const byItem = useMemo(() => groupByItem(reservations ?? []), [reservations]);
  const columns = gridColumns(useViewportWidth(), MAX_WIDTH, CARD_MIN);
  const shown = showArchived ? items : items.filter((item) => !item.archived);
  const editingItem = editing && editing !== 'new' ? (items.find((item) => item.id === editing) ?? null) : null;

  /** Units at the Masia now: total minus what is picked up (reserved units are still there). */
  const home = (item: GearItem) =>
    reservations === undefined
      ? undefined
      : Math.max(
          0,
          item.total_qty - (byItem.get(item.id) ?? []).filter((r) => r.status === 'picked_up').reduce((n, r) => n + r.qty, 0),
        );

  const save = async (input: GearItemInput) => {
    if (editingItem) await updateItem(editingItem.id, input);
    else await createItem(input);
    setEditing(null);
    onItemsChanged();
  };

  const toggleArchived = async (item: GearItem) => {
    setBusy(true);
    setErrorKey(null);
    try {
      await archiveItem(item.id, !item.archived);
      setEditing(null);
      onItemsChanged();
    } catch (e) {
      setErrorKey(e instanceof GearError ? e.key : 'common.error');
    } finally {
      setBusy(false);
    }
  };

  const form = (item: GearItem | null) =>
    userId ? (
      <ItemForm key={item?.id ?? 'new'} userId={userId} item={item} onSubmit={save} onCancel={() => setEditing(null)} />
    ) : null;

  return (
    <View style={styles.root}>
      <View style={styles.bar}>
        {editing === 'new' ? null : <Button label={t('material.admin.newItem')} onPress={() => setEditing('new')} />}
        <View style={styles.toggle}>
          <Toggle label={t('material.admin.showArchived')} value={showArchived} onChange={setShowArchived} />
        </View>
      </View>
      {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
      {editing === 'new' ? <View style={styles.panel}>{form(null)}</View> : null}
      {shown.length === 0 ? <Body>{t('material.admin.noItems')}</Body> : null}

      <View style={styles.grid}>
        {rowsOf(shown, columns).map((row) => {
          const openHere = row.find((item) => item.id === editingItem?.id) ?? null;
          return (
            <Fragment key={row[0].id}>
              <View style={styles.row}>
                {row.map((item) => (
                  <View key={item.id} style={[styles.cell, { width: `${100 / columns}%` }]}>
                    <AdminItemCard
                      item={item}
                      home={home(item)}
                      open={openHere?.id === item.id}
                      onEdit={() => setEditing(openHere?.id === item.id ? null : item.id)}
                      onShowReservations={() => onShowReservations(item.id)}
                    />
                  </View>
                ))}
              </View>
              {/* The panel opens under the item's row: the small cards have no room for it. */}
              {openHere ? (
                <View style={styles.panel} testID={`item-panel-${openHere.id}`}>
                  {form(openHere)}
                  {reservations ? (
                    <ItemHolders
                      itemId={openHere.id}
                      totalQty={openHere.total_qty}
                      reservations={byItem.get(openHere.id) ?? []}
                      today={today}
                    />
                  ) : null}
                  <View style={styles.actions}>
                    <Button
                      label={t(openHere.archived ? 'material.admin.unarchive' : 'material.admin.archive')}
                      accessibilityLabel={t(openHere.archived ? 'material.admin.unarchiveLabel' : 'material.admin.archiveLabel', {
                        name: openHere.name,
                      })}
                      variant="ghost"
                      onPress={() => toggleArchived(openHere)}
                      loading={busy}
                    />
                  </View>
                </View>
              ) : null}
            </Fragment>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.md },
  bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  toggle: { minWidth: 200 },
  grid: { gap: CARD_GAP },
  row: { flexDirection: 'row', marginHorizontal: -CARD_GAP / 2 },
  cell: { paddingHorizontal: CARD_GAP / 2 },
  panel: {
    backgroundColor: colors.surface,
    borderColor: colors.hairline,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: space.md,
    gap: space.md,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
