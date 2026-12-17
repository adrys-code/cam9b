import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, space } from '@/theme/tokens';
import { formatCents } from '@/treasury/money';
import { Button } from '@/ui/Button';
import { CheckChip } from '@/ui/CheckChip';
import { SegmentedChoice } from '@/ui/Choice';
import { TextField } from '@/ui/TextField';
import { Toggle } from '@/ui/Toggle';
import { Notice } from '@/ui/Text';

import { saveProduct, ShopError, uploadProductPhotos, type ShopProduct } from '../api';
import { sortCategories, type ShopCategory } from '../categories';
import { MonoPill, ProductPhoto, Swatch } from '../parts';
import { draftFromProduct, draftToProduct, emptyDraft, splitList, type ColorDraft, type ProductDraft } from '../productForm';
import { sizesPill } from '../ProductCard';
import { AdminCategories } from './AdminCategories';

/**
 * Admin › Botiga › Productes: the catalogue (hidden products too, marked «Amagat»), its categories
 * and a product's form: name, category, description, price, photos (each for a colour or for
 * all), variants and the spec sheet.
 */
export function AdminProducts({
  products,
  categories,
  adminId,
  onChanged,
}: {
  products: ShopProduct[];
  categories: ShopCategory[];
  adminId: string;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<ProductDraft | null>(null);
  const [saved, setSaved] = useState(false);

  if (draft) {
    return (
      <ProductForm
        initial={draft}
        categories={categories}
        adminId={adminId}
        onCancel={() => setDraft(null)}
        onSaved={() => {
          setDraft(null);
          setSaved(true);
          onChanged();
        }}
      />
    );
  }

  const nextSort = products.reduce((m, p) => Math.max(m, p.sort), 0) + 10;
  const categoryOf = new Map(categories.map((c) => [c.id, c.name]));
  return (
    <View style={styles.wrap}>
      <AdminCategories categories={categories} products={products} adminId={adminId} onChanged={onChanged} />
      <Text style={styles.label}>{t('shop.admin.sections.products')}</Text>
      {saved ? <Notice tone="success">{t('shop.admin.products.saved')}</Notice> : null}
      <View style={styles.actions}>
        <Button label={t('shop.admin.products.new')} onPress={() => setDraft(emptyDraft(nextSort))} testID="new-product" />
      </View>
      <View style={styles.list}>
        {products.map((p) => (
          <View key={p.id} style={styles.item} testID={`admin-product-${p.slug}`}>
            <ProductPhoto path={p.photos[0]?.path} style={{ width: 64, height: 64, borderRadius: radius.control }} />
            <View style={styles.itemBody}>
              <Text style={styles.itemName}>{p.name}</Text>
              <View style={styles.itemMeta}>
                <Text style={styles.price}>{formatCents(p.priceCents)}</Text>
                <MonoPill label={sizesPill(p, t)} />
                {p.active ? null : <MonoPill label={t('shop.admin.products.hidden')} />}
                <Text style={styles.small}>{(p.categoryId && categoryOf.get(p.categoryId)) || t('shop.admin.products.noCategory')}</Text>
              </View>
            </View>
            <Button
              compact
              variant="outline"
              label={t('shop.admin.products.edit')}
              onPress={() => {
                setSaved(false);
                setDraft(draftFromProduct(p));
              }}
              testID={`edit-${p.slug}`}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

function ProductForm({
  initial,
  categories,
  adminId,
  onCancel,
  onSaved,
}: {
  initial: ProductDraft;
  categories: ShopCategory[];
  adminId: string;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [d, setD] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const models = splitList(d.models);
  const set = (patch: Partial<ProductDraft>) => setD((x) => ({ ...x, ...patch }));
  const setColor = (i: number, patch: Partial<ColorDraft>) => set({ colors: d.colors.map((c, j) => (j === i ? { ...c, ...patch } : c)) });

  const save = async () => {
    setError(null);
    const r = draftToProduct(d);
    if (!r.ok) {
      setError(t(r.error));
      return;
    }
    setSaving(true);
    try {
      await saveProduct(r.product, adminId);
      onSaved();
    } catch (e) {
      setError(t(e instanceof ShopError ? e.key : 'common.unexpectedError'));
    } finally {
      setSaving(false);
    }
  };

  const addPhotos = async () => {
    setError(null);
    setUploading(true);
    try {
      const paths = await uploadProductPhotos();
      setD((x) => ({ ...x, photos: [...x.photos, ...paths.map((path) => ({ path, color: null }))] }));
    } catch (e) {
      setError(t(e instanceof ShopError ? e.key : 'shop.admin.errors.upload'));
    } finally {
      setUploading(false);
    }
  };

  /** The photo's colour cycles: all → each colour in turn → all. */
  const cycleColor = (i: number) => {
    const keys = d.colors.map((c) => c.key).filter(Boolean);
    const current = d.photos[i].color;
    const next = current === null ? (keys[0] ?? null) : (keys[keys.indexOf(current) + 1] ?? null);
    set({ photos: d.photos.map((p, j) => (j === i ? { ...p, color: next } : p)) });
  };

  return (
    <View style={styles.form} testID="product-form">
      <TextField label={t('shop.admin.products.name')} value={d.name} onChangeText={(name) => set({ name })} testID="product-name" />
      <SegmentedChoice
        label={t('shop.admin.products.category')}
        value={d.categoryId ?? ''}
        onChange={(v) => set({ categoryId: v || null })}
        options={[
          { value: '', label: t('shop.admin.products.noCategory') },
          ...sortCategories(categories).map((c) => ({ value: c.id, label: c.name })),
        ]}
      />
      <TextField label={t('shop.admin.products.slug')} value={d.slug} onChangeText={(slug) => set({ slug })} autoCapitalize="none" placeholder="polar" />
      <TextField label={t('shop.admin.products.description')} value={d.description} onChangeText={(description) => set({ description })} multiline style={styles.multi} />
      <View style={styles.pair}>
        <View style={styles.half}>
          <TextField label={t('shop.admin.products.price')} value={d.price} onChangeText={(price) => set({ price })} keyboardType="decimal-pad" testID="product-price" />
        </View>
        <View style={styles.half}>
          <TextField label={t('shop.admin.products.sort')} value={d.sort} onChangeText={(sort) => set({ sort })} keyboardType="number-pad" />
        </View>
      </View>
      <Toggle label={t('shop.admin.products.active')} value={d.active} onChange={(active) => set({ active })} />

      <TextField label={t('shop.admin.products.models')} value={d.models} onChangeText={(m) => set({ models: m })} placeholder="Home, Dona" />
      <TextField label={t('shop.admin.products.sizes')} value={d.sizes} onChangeText={(sizes) => set({ sizes })} placeholder="XS, S, M, L, XL" />

      <Text style={styles.label}>{t('shop.admin.products.colors')}</Text>
      {d.colors.map((c, i) => (
        <View key={i} style={styles.colorRow}>
          <View style={styles.colorFields}>
            {/^#[0-9a-fA-F]{6}$/.test(c.hex) ? <Swatch color={{ key: c.key || `new${i}`, name: c.name, hex: c.hex, panel: c.panel }} size={28} /> : null}
            <View style={styles.grow}>
              <TextField label={t('shop.admin.products.colorName')} value={c.name} onChangeText={(name) => setColor(i, { name })} />
            </View>
            <View style={styles.hex}>
              <TextField label={t('shop.admin.products.colorHex')} value={c.hex} onChangeText={(hex) => setColor(i, { hex })} autoCapitalize="none" placeholder="#3A4250" />
            </View>
          </View>
          {models.length > 0 ? (
            <View style={styles.chips}>
              <Text style={styles.small}>{t('shop.admin.products.colorModels')}</Text>
              {models.map((m) => (
                <CheckChip
                  key={m}
                  label={m}
                  checked={c.models.includes(m)}
                  onPress={() => setColor(i, { models: c.models.includes(m) ? c.models.filter((x) => x !== m) : [...c.models, m] })}
                />
              ))}
            </View>
          ) : null}
          <View style={styles.actions}>
            <Button compact variant="ghost" label={t('shop.admin.products.removeColor')} onPress={() => set({ colors: d.colors.filter((_, j) => j !== i) })} />
          </View>
        </View>
      ))}
      <View style={styles.actions}>
        <Button compact variant="outline" label={t('shop.admin.products.addColor')} onPress={() => set({ colors: [...d.colors, { key: '', name: '', hex: '', models: [] }] })} />
      </View>

      <Text style={styles.label}>{t('shop.admin.products.photos')}</Text>
      <View style={styles.photos}>
        {d.photos.map((p, i) => (
          <View key={p.path} style={styles.photo}>
            <ProductPhoto path={p.path} alt={t('shop.admin.products.photoAlt', { n: i + 1, name: d.name })} style={{ width: 120, height: 120, borderRadius: radius.control }} />
            <Pressable accessibilityRole="button" onPress={() => cycleColor(i)} style={styles.photoColor}>
              <Text style={styles.small}>
                {t('shop.admin.products.photoColor')}: {d.colors.find((c) => c.key && c.key === p.color)?.name ?? t('shop.admin.products.anyColor')}
              </Text>
            </Pressable>
            <View style={styles.photoActions}>
              {i > 0 ? (
                <Button compact variant="ghost" label={t('shop.admin.products.first')} onPress={() => set({ photos: [p, ...d.photos.filter((_, j) => j !== i)] })} />
              ) : null}
              <Button compact variant="ghost" label={t('shop.admin.products.removePhoto')} onPress={() => set({ photos: d.photos.filter((_, j) => j !== i) })} />
            </View>
          </View>
        ))}
      </View>
      <View style={styles.actions}>
        <Button compact variant="outline" label={t('shop.admin.products.addPhotos')} loading={uploading} onPress={addPhotos} />
      </View>

      <TextField label={t('shop.admin.products.specs')} value={d.specs} onChangeText={(specs) => set({ specs })} multiline style={styles.multi} />

      {error ? <Notice tone="error">{error}</Notice> : null}
      <View style={styles.actions}>
        <Button label={t('shop.admin.products.save')} loading={saving} onPress={save} testID="save-product" />
        <Button variant="ghost" label={t('shop.admin.products.cancel')} onPress={onCancel} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  list: { borderTopWidth: 1, borderColor: colors.ink },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, borderBottomWidth: 1, borderColor: colors.hairline },
  itemBody: { flex: 1, gap: 4 },
  itemName: { fontFamily: fonts.condensed, fontSize: 20, textTransform: 'uppercase', color: colors.ink },
  itemMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  price: { fontFamily: fonts.body, fontWeight: '700', fontSize: 15, color: colors.ink },
  form: { gap: space.md, maxWidth: 640 },
  multi: { minHeight: 96, textAlignVertical: 'top' },
  pair: { flexDirection: 'row', gap: space.md },
  half: { flex: 1 },
  label: { fontFamily: fonts.mono, fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, color: colors.ink, marginTop: space.sm },
  colorRow: { gap: space.sm, padding: space.md, borderWidth: 1, borderColor: colors.hairline, borderRadius: radius.card },
  colorFields: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm, flexWrap: 'wrap' },
  grow: { flexGrow: 1, flexBasis: 160 },
  hex: { width: 140 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  small: { fontFamily: fonts.body, fontSize: 13, color: colors.sub },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  photo: { width: 120, gap: 4 },
  photoColor: { minHeight: 32, justifyContent: 'center' },
  photoActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
});
