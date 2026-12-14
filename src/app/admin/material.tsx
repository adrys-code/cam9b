import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, StyleSheet, View } from 'react-native';

import { AdminTabs } from '@/admin/AdminTabs';
import { useAuth } from '@/auth/AuthProvider';
import { utcToMadridParts } from '@/events/dates';
import { useLoader } from '@/lib/useLoader';
import { useNow } from '@/lib/useNow';
import { archiveItem, createItem, gearPhotoUrl, GearError, listItems, listOpenReservations, updateItem } from '@/material/api';
import { ItemForm } from '@/material/ItemForm';
import { groupByItem, ItemHolders } from '@/material/ItemHolders';
import { MaterialCalendar } from '@/material/MaterialCalendar';
import { OpenReservations } from '@/material/OpenReservations';
import type { GearItem, GearItemInput } from '@/material/types';
import { colors, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Body, Notice, Title } from '@/ui/Text';

const listAllItems = () => listItems(true);

type Editing = { item: GearItem | null } | null;

export default function AdminMaterialScreen() {
  const { t } = useTranslation();
  const { profile } = useAuth();
  const { data: items, reload: reloadItems } = useLoader(listAllItems);
  const { data: reservations, reload: reloadReservations } = useLoader(listOpenReservations);
  const [editing, setEditing] = useState<Editing>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  // "Today" is read only once hydrated: the pre-rendered HTML must not depend on the build date.
  const nowMs = useNow();
  const byItem = useMemo(() => groupByItem(reservations ?? []), [reservations]);
  const today = useMemo(() => (nowMs === null ? null : utcToMadridParts(new Date(nowMs).toISOString()).date), [nowMs]);

  const save = async (input: GearItemInput) => {
    if (editing?.item) await updateItem(editing.item.id, input);
    else await createItem(input);
    setEditing(null);
    reloadItems();
  };

  const toggleArchived = async (item: GearItem) => {
    setBusyId(item.id);
    setErrorKey(null);
    try {
      await archiveItem(item.id, !item.archived);
      reloadItems();
    } catch (e) {
      setErrorKey(e instanceof GearError ? e.key : 'common.error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Screen maxWidth={720}>
      <AdminTabs />
      <Title>{t('material.admin.title')}</Title>

      <Body accessibilityRole="header" style={styles.section}>
        {t('material.admin.calendar.title')}
      </Body>
      {reservations && today ? <MaterialCalendar reservations={reservations} today={today} /> : null}

      <Body accessibilityRole="header" style={styles.section}>
        {t('material.admin.open.title')}
      </Body>
      {reservations ? <OpenReservations reservations={reservations} today={today} onChanged={reloadReservations} /> : null}

      <View style={styles.sectionRow}>
        <Body accessibilityRole="header" style={styles.section}>
          {t('material.admin.inventory')}
        </Body>
        {editing ? null : <Button label={t('material.admin.newItem')} onPress={() => setEditing({ item: null })} />}
      </View>
      {editing && profile ? (
        <ItemForm
          key={editing.item?.id ?? 'new'}
          userId={profile.id}
          item={editing.item}
          onSubmit={save}
          onCancel={() => setEditing(null)}
        />
      ) : null}
      {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
      {items?.length === 0 ? <Body>{t('material.admin.noItems')}</Body> : null}
      {items?.map((item) => {
        const photo = gearPhotoUrl(item.photo_path);
        return (
          <View key={item.id} style={item.archived ? styles.archivedCard : styles.card}>
            <View style={styles.itemRow}>
              {photo ? <Image source={{ uri: photo }} style={styles.thumb} accessibilityIgnoresInvertColors /> : null}
              <View style={styles.itemText}>
                <Body style={styles.name}>{item.name}</Body>
                <Body style={styles.sub}>
                  {t(`material.categories.${item.category}`)} · {t('material.admin.units', { count: item.total_qty })}
                </Body>
                {item.archived ? <Notice>{t('material.admin.archived')}</Notice> : null}
                {item.notes ? <Body style={styles.sub}>{item.notes}</Body> : null}
              </View>
            </View>
            {reservations ? (
              <ItemHolders
                itemId={item.id}
                totalQty={item.total_qty}
                reservations={byItem.get(item.id) ?? []}
                today={today}
              />
            ) : null}
            <View style={styles.actions}>
              <Button
                label={t('material.admin.edit')}
                accessibilityLabel={t('material.admin.editLabel', { name: item.name })}
                variant="outline"
                onPress={() => setEditing({ item })}
              />
              <Button
                label={t(item.archived ? 'material.admin.unarchive' : 'material.admin.archive')}
                accessibilityLabel={t(item.archived ? 'material.admin.unarchiveLabel' : 'material.admin.archiveLabel', {
                  name: item.name,
                })}
                variant="ghost"
                onPress={() => toggleArchived(item)}
                loading={busyId === item.id}
              />
            </View>
          </View>
        );
      })}
    </Screen>
  );
}

const card = {
  backgroundColor: colors.surface,
  borderColor: colors.border,
  borderWidth: 1,
  borderRadius: radius.md,
  padding: space.md,
  gap: space.sm,
} as const;

const styles = StyleSheet.create({
  section: { fontWeight: '600', fontSize: 20, marginTop: space.sm },
  sectionRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  card,
  archivedCard: { ...card, backgroundColor: colors.tint, opacity: 0.8 },
  itemRow: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  itemText: { flex: 1, gap: space.xs },
  thumb: { width: 72, height: 72, borderRadius: radius.sm, backgroundColor: colors.tint },
  name: { fontWeight: '600' },
  sub: { color: colors.sub },
  actions: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
});
