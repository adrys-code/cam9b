import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { confirm } from '@/ui/confirm';
import { MonoLabel } from '@/ui/MonoLabel';
import { Notice } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

import { deleteCategory, saveCategory, setCategorySorts, ShopError, type CategoryInput, type ShopProduct } from '../api';
import { moveCategory, sortCategories, type ShopCategory } from '../categories';
import { slugify } from '../productForm';

/**
 * Admin › Botiga › Productes › Categories: list, add, rename (ca + es), move up/down and delete.
 * A new category's address (`?cat=`) comes from its Catalan name and stays when it is renamed.
 * Deleting one only takes it off its products (after a confirm).
 */
export function AdminCategories({
  categories,
  products,
  adminId,
  onChanged,
}: {
  categories: ShopCategory[];
  products: ShopProduct[];
  adminId: string;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<CategoryInput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const list = sortCategories(categories);
  const countOf = (id: string) => products.filter((p) => p.categoryId === id).length;

  const run = async (action: () => Promise<void>) => {
    setError(null);
    setBusy(true);
    try {
      await action();
      onChanged();
      return true;
    } catch (e) {
      setError(t(e instanceof ShopError ? e.key : 'common.unexpectedError'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!editing) return;
    const name = editing.name.trim();
    const slug = editing.id ? editing.slug : slugify(name);
    if (!name || !slug) {
      setError(t('shop.admin.categories.errors.name'));
      return;
    }
    if (await run(() => saveCategory({ ...editing, name, slug, nameEs: editing.nameEs.trim() }, adminId))) setEditing(null);
  };

  const remove = async (c: ShopCategory) => {
    const ok = await confirm(t('shop.admin.categories.confirmDelete', { name: c.name, count: countOf(c.id) }));
    if (ok) await run(() => deleteCategory(c.id));
  };

  const move = (c: ShopCategory, step: -1 | 1) => {
    const sorts = moveCategory(list, c.id, step);
    if (sorts.length > 0) void run(() => setCategorySorts(sorts, adminId));
  };

  const nextSort = list.reduce((m, c) => Math.max(m, c.sort), 0) + 10;
  const form = editing ? (
    <View style={styles.form} testID="category-form">
      <TextField label={t('shop.admin.categories.name')} value={editing.name} onChangeText={(name) => setEditing({ ...editing, name })} testID="category-name" />
      <TextField
        label={t('shop.admin.categories.nameEs')}
        value={editing.nameEs}
        onChangeText={(nameEs) => setEditing({ ...editing, nameEs })}
        testID="category-name-es"
      />
      <View style={styles.actions}>
        <Button compact label={t('shop.admin.categories.save')} loading={busy} onPress={save} testID="save-category" />
        <Button compact variant="ghost" label={t('shop.admin.categories.cancel')} onPress={() => setEditing(null)} />
      </View>
    </View>
  ) : null;

  return (
    <View style={styles.wrap} testID="admin-categories">
      <MonoLabel>{t('shop.admin.categories.title')}</MonoLabel>
      <Text style={styles.help}>{t('shop.admin.categories.help')}</Text>
      <View style={styles.list}>
        {list.length === 0 ? <Text style={styles.help}>{t('shop.admin.categories.empty')}</Text> : null}
        {list.map((c, i) =>
          editing?.id === c.id ? (
            <View key={c.id}>{form}</View>
          ) : (
            <View key={c.id} style={styles.item} testID={`admin-category-${c.slug}`}>
              <View style={styles.itemBody}>
                <Text style={styles.itemName}>{c.name}</Text>
                <Text style={styles.meta}>
                  {c.nameEs ? `${c.nameEs} · ` : ''}
                  {t('shop.admin.categories.products', { count: countOf(c.id) })}
                </Text>
              </View>
              <View style={styles.actions}>
                <Button
                  compact
                  variant="outline"
                  label="↑"
                  accessibilityLabel={t('shop.admin.categories.up', { name: c.name })}
                  disabled={i === 0 || busy}
                  onPress={() => move(c, -1)}
                  testID={`category-up-${c.slug}`}
                />
                <Button
                  compact
                  variant="outline"
                  label="↓"
                  accessibilityLabel={t('shop.admin.categories.down', { name: c.name })}
                  disabled={i === list.length - 1 || busy}
                  onPress={() => move(c, 1)}
                  testID={`category-down-${c.slug}`}
                />
                <Button
                  compact
                  variant="outline"
                  label={t('shop.admin.categories.edit')}
                  onPress={() => {
                    setError(null);
                    setEditing({ id: c.id, slug: c.slug, name: c.name, nameEs: c.nameEs ?? '', sort: c.sort });
                  }}
                  testID={`edit-category-${c.slug}`}
                />
                <Button compact variant="ghost" label={t('shop.admin.categories.delete')} disabled={busy} onPress={() => remove(c)} testID={`delete-category-${c.slug}`} />
              </View>
            </View>
          ),
        )}
      </View>
      {editing && !editing.id ? form : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {editing ? null : (
        <View style={styles.actions}>
          <Button
            compact
            variant="outline"
            label={t('shop.admin.categories.new')}
            onPress={() => {
              setError(null);
              setEditing({ slug: '', name: '', nameEs: '', sort: nextSort });
            }}
            testID="new-category"
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  help: { fontFamily: fonts.body, fontSize: 14, color: colors.sub },
  list: { borderTopWidth: 1, borderColor: colors.ink },
  item: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.md, paddingVertical: space.sm, borderBottomWidth: 1, borderColor: colors.hairline },
  itemBody: { flexGrow: 1, flexBasis: 180, gap: 2 },
  itemName: { fontFamily: fonts.condensed, fontSize: 18, textTransform: 'uppercase', color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: 13, color: colors.sub },
  form: { gap: space.sm, paddingVertical: space.md, maxWidth: 640 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
