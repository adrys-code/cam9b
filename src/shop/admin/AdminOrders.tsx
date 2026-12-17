import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { exportFileName, saveCsv } from '@/admin/memberExport';
import { colors, fonts, space } from '@/theme/tokens';
import { formatCents } from '@/treasury/money';
import { Button } from '@/ui/Button';
import { SegmentedChoice } from '@/ui/Choice';
import { confirm } from '@/ui/confirm';
import { toLang } from '@/ui/dateFormat';
import { StatsStrip } from '@/ui/StatsStrip';
import { Body, Notice } from '@/ui/Text';

import { advanceOrders } from '../api';
import { madridDay } from '../OrderSteps';
import { adminOrders, lineText, orderLabel, shopCounts, toOrderByOrder, toOrderCsv, toOrderList, type AdminFilter, type Order } from '../orders';
import { StatusChip } from '../parts';

const FILTERS: AdminFilter[] = ['paid', 'ordered', 'ready', 'picked_up', 'all'];
/** The one step an admin moves each status to. */
const NEXT: Partial<Record<Order['status'], 'ordered' | 'ready' | 'picked_up'>> = { paid: 'ordered', ordered: 'ready', ready: 'picked_up' };

/**
 * Admin › Botiga › Comandes: the counts, the orders by status with the one action each takes,
 * and «Per encarregar» (what to ask the supplier for, all at once, with its CSV).
 */
export function AdminOrders({ orders, today, onChanged }: { orders: Order[]; today: string | null; onChanged: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = toLang(i18n.language);
  const [filter, setFilter] = useState<AdminFilter>('paid');
  const [toOrderView, setToOrderView] = useState<'product' | 'order'>('product');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const counts = shopCounts(orders, today ?? '');
  const shown = adminOrders(orders, filter);
  const toOrder = toOrderList(orders);
  const toOrderIds = [...new Set(toOrder.flatMap((r) => r.orderIds))];

  const advance = async (key: string, ids: string[], status: 'ordered' | 'ready' | 'picked_up') => {
    setBusy(key);
    setError(null);
    try {
      await advanceOrders(ids, status);
      onChanged();
    } catch {
      setError(t('common.unexpectedError'));
    } finally {
      setBusy(null);
    }
  };

  const markAll = async () => {
    if (toOrderIds.length === 0) return;
    if (!(await confirm(t('shop.admin.toOrder.confirmAll', { count: toOrderIds.length })))) return;
    await advance('all', toOrderIds, 'ordered');
  };

  const downloadCsv = async () => {
    setError(null);
    try {
      const csv = toOrderCsv(toOrder, {
        product: t('shop.admin.toOrder.product'),
        variant: t('shop.admin.toOrder.variant'),
        quantity: t('shop.admin.toOrder.quantity'),
        orders: t('shop.admin.toOrder.orders'),
      });
      await saveCsv(csv, exportFileName(t('shop.admin.toOrder.fileTitle'), today ?? '', 'csv'), Platform.OS);
    } catch {
      setError(t('common.unexpectedError'));
    }
  };

  return (
    <View style={styles.wrap}>
      <StatsStrip
        stats={[
          { label: t('shop.admin.kpis.toOrder'), value: String(counts.toOrder) },
          { label: t('shop.admin.kpis.ordered'), value: String(counts.ordered) },
          { label: t('shop.admin.kpis.ready'), value: String(counts.ready) },
          { label: t('shop.admin.kpis.sold'), value: formatCents(counts.soldThisYearCents) },
        ]}
      />

      <SegmentedChoice
        label={t('shop.admin.filters.label')}
        hideLabel
        value={filter}
        onChange={setFilter}
        options={FILTERS.map((f) => ({ value: f, label: t(`shop.admin.filters.${f}`) }))}
      />

      {error ? <Notice tone="error">{error}</Notice> : null}

      {shown.length === 0 ? (
        <Body style={styles.muted}>{t('shop.admin.empty')}</Body>
      ) : (
        <View style={styles.list}>
          {shown.map((o) => {
            const next = NEXT[o.status];
            const member = o.buyerRole === 'member' || o.buyerRole === 'admin';
            return (
              <View key={o.id} style={styles.row} testID={`admin-order-${o.number}`}>
                <View style={styles.colRef}>
                  <Text style={styles.ref}>{orderLabel(o)}</Text>
                  <Text style={styles.note}>{madridDay(o.paidAt ?? o.createdAt, lang)}</Text>
                </View>
                <View style={styles.colWho}>
                  <Body>{o.buyerName}</Body>
                  {o.buyerRole ? <Text style={styles.note}>{t(member ? 'shop.admin.member' : 'shop.admin.nonMember')}</Text> : null}
                </View>
                <View style={styles.colLines}>
                  {o.lines.map((l, i) => (
                    <Body key={i} style={styles.line}>
                      {lineText(l)}
                    </Body>
                  ))}
                </View>
                <Text style={styles.total}>{formatCents(o.totalCents)}</Text>
                <View style={styles.colStatus}>
                  <StatusChip status={o.status} short />
                </View>
                <View style={styles.colAction}>
                  {next ? (
                    <Button
                      compact
                      variant="outline"
                      label={t(`shop.admin.actions.${next}`)}
                      loading={busy === o.id}
                      disabled={busy !== null}
                      onPress={() => advance(o.id, [o.id], next)}
                      testID={`advance-${o.number}`}
                    />
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      )}

      <View style={styles.toOrder}>
        <Text style={styles.h2} accessibilityRole="header">
          {t('shop.admin.toOrder.title')}
        </Text>
        <Body style={styles.muted}>{t('shop.admin.toOrder.text')}</Body>
        {toOrder.length === 0 ? (
          <Body style={styles.muted}>{t('shop.admin.toOrder.empty')}</Body>
        ) : (
          <>
            <SegmentedChoice
              label={t('shop.admin.toOrder.view')}
              hideLabel
              value={toOrderView}
              onChange={setToOrderView}
              options={[
                { value: 'product', label: t('shop.admin.toOrder.byProduct') },
                { value: 'order', label: t('shop.admin.toOrder.byOrder') },
              ]}
            />
            {toOrderView === 'order' ? (
              <View style={styles.list} testID="to-order-by-order">
                {toOrderByOrder(orders).map((o) => (
                  <View key={o.id} style={styles.row} testID={`to-order-order-${o.number}`}>
                    <View style={styles.colRef}>
                      <Text style={styles.ref}>{orderLabel(o)}</Text>
                      <Text style={styles.note}>{madridDay(o.paidAt ?? o.createdAt, lang)}</Text>
                    </View>
                    <View style={styles.colWho}>
                      <Body>{o.buyerName}</Body>
                    </View>
                    <View style={styles.colLines}>
                      {o.lines.map((l, i) => (
                        <Body key={i} style={styles.line}>
                          {lineText(l)}
                        </Body>
                      ))}
                    </View>
                  </View>
                ))}
              </View>
            ) : (
            <View style={styles.list} testID="to-order">
              <View style={styles.headRow}>
                <Text style={[styles.th, styles.cProduct]}>{t('shop.admin.toOrder.product')}</Text>
                <Text style={[styles.th, styles.cVariant]}>{t('shop.admin.toOrder.variant')}</Text>
                <Text style={[styles.th, styles.cQty]}>{t('shop.admin.toOrder.quantity')}</Text>
                <Text style={[styles.th, styles.cOrders]}>{t('shop.admin.toOrder.orders')}</Text>
              </View>
              {toOrder.map((r) => (
                <View key={r.key} style={styles.tRow}>
                  <Body style={styles.cProduct}>{r.productName}</Body>
                  <Body style={styles.cVariant}>{r.variant || t('shop.admin.toOrder.oneSize')}</Body>
                  <Text style={[styles.qty, styles.cQty]}>{r.quantity}</Text>
                  <View style={styles.cOrders}>
                    {r.refs.map((x) => (
                      <Body key={x.id}>{`${x.label} · ${x.buyerName}`}</Body>
                    ))}
                  </View>
                </View>
              ))}
            </View>
            )}
            <View style={styles.actions}>
              <Button
                variant="ink"
                label={t('shop.admin.toOrder.markAll')}
                loading={busy === 'all'}
                disabled={busy !== null}
                onPress={markAll}
                testID="mark-all-ordered"
              />
              <Button variant="outline" label={t('shop.admin.toOrder.csv')} onPress={downloadCsv} testID="to-order-csv" />
            </View>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.lg },
  muted: { color: colors.sub },
  list: { borderTopWidth: 1, borderColor: colors.ink },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    borderBottomWidth: 1,
    borderColor: colors.hairline,
  },
  colRef: { width: 96 },
  colWho: { width: 150 },
  colLines: { flexGrow: 1, flexBasis: 220, gap: 2 },
  colStatus: { width: 110 },
  colAction: { minWidth: 170, alignItems: 'flex-start' },
  ref: { fontFamily: fonts.body, fontWeight: '700', fontSize: 15, color: colors.ink },
  note: { fontFamily: fonts.mono, fontSize: 11, color: colors.sub, marginTop: 2 },
  line: { fontSize: 14 },
  total: { fontFamily: fonts.body, fontWeight: '700', fontSize: 15, color: colors.ink, width: 80 },
  toOrder: { gap: space.md, marginTop: space.lg },
  h2: { fontFamily: fonts.display, fontSize: 32, lineHeight: 34, color: colors.ink },
  headRow: { flexDirection: 'row', gap: space.md, paddingVertical: space.sm, borderBottomWidth: 1, borderColor: colors.hairline },
  th: { fontFamily: fonts.mono, fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, color: colors.sub },
  tRow: { flexDirection: 'row', gap: space.md, paddingVertical: space.sm, borderBottomWidth: 1, borderColor: colors.hairline, alignItems: 'center' },
  cProduct: { flex: 3 },
  cVariant: { flex: 3 },
  cQty: { flex: 1 },
  cOrders: { flex: 2 },
  qty: { fontFamily: fonts.body, fontWeight: '700', fontSize: 15, color: colors.ink },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
});
