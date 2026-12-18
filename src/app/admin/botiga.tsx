import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AdminTabs } from '@/admin/AdminTabs';
import { useAuth } from '@/auth/AuthProvider';
import { utcToMadridParts } from '@/events/dates';
import { useLoader } from '@/lib/useLoader';
import { useNow } from '@/lib/useNow';
import { AdminOrders } from '@/shop/admin/AdminOrders';
import { AdminPickup } from '@/shop/admin/AdminPickup';
import { AdminProducts } from '@/shop/admin/AdminProducts';
import { HandlingFeePanel } from '@/shop/admin/HandlingFeePanel';
import { getShopSettings, listAllOrders, listCategories, listProducts } from '@/shop/api';
import { space } from '@/theme/tokens';
import { MonoLabel } from '@/ui/MonoLabel';
import { Screen } from '@/ui/Screen';
import { SubTabs } from '@/ui/SubTabs';
import { Title } from '@/ui/Text';

const SECTIONS = [
  { value: 'comandes', label: 'orders' },
  { value: 'productes', label: 'products' },
  { value: 'recollida', label: 'settings' },
  { value: 'despeses', label: 'fees' },
] as const;
type Section = (typeof SECTIONS)[number]['value'];

const firstParam = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const parseSection = (v: string | undefined): Section => SECTIONS.find((s) => s.value === v)?.value ?? 'comandes';

/**
 * /admin/botiga: the shop's orders (what to ask the supplier for, what has arrived, what was
 * picked up), its products, the pickup texts and the handling fee of online payments. The section lives in `?s=`.
 */
export default function AdminShopScreen() {
  const { t } = useTranslation();
  const { profile } = useAuth();
  const section = parseSection(firstParam(useLocalSearchParams<{ s?: string }>().s));
  const { data: orders, reload: reloadOrders } = useLoader(listAllOrders);
  const { data: products, reload: reloadProducts } = useLoader(listProducts);
  const { data: categories, reload: reloadCategories } = useLoader(listCategories);
  const { data: settings, reload: reloadSettings } = useLoader(getShopSettings);
  const nowMs = useNow();
  const today = useMemo(() => (nowMs === null ? null : utcToMadridParts(new Date(nowMs).toISOString()).date), [nowMs]);
  const toOrder = orders?.filter((o) => o.status === 'paid').length ?? 0;
  const loading = <MonoLabel tone="muted">{t('common.loading')}</MonoLabel>;

  return (
    <Screen maxWidth={960}>
      <AdminTabs />
      <Title>{t('shop.admin.title')}</Title>
      <SubTabs
        label={t('shop.admin.sections.label')}
        value={section}
        onChange={(s) => router.setParams({ s })}
        tabs={SECTIONS.map(({ value, label }) =>
          value === 'comandes'
            ? { value, label: t(`shop.admin.sections.${label}`), badge: toOrder, badgeLabel: `${t('shop.admin.sections.orders')}, ${t('shop.admin.kpis.toOrder').toLowerCase()}: ${toOrder}` }
            : { value, label: t(`shop.admin.sections.${label}`) },
        )}
      />
      {section === 'comandes' ? (orders ? <AdminOrders orders={orders} today={today} onChanged={reloadOrders} /> : loading) : null}
      {section === 'productes' ? (
        products && categories ? (
          <AdminProducts
            products={products}
            categories={categories}
            adminId={profile?.id ?? ''}
            onChanged={() => {
              reloadProducts();
              reloadCategories();
            }}
          />
        ) : (
          loading
        )
      ) : null}
      {section === 'recollida' ? (
        <View style={styles.settings}>
          {settings ? <AdminPickup settings={settings} adminId={profile?.id ?? ''} onSaved={reloadSettings} /> : loading}
        </View>
      ) : null}
      {section === 'despeses' ? <HandlingFeePanel /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  settings: { gap: space.lg },
});
