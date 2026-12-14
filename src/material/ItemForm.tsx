import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Image, StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { GEAR_GROUPS, sortedGearKeys } from '@/events/gearCatalog';
import { pickPhotos } from '@/sortides/photos';
import { colors, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { SegmentedChoice } from '@/ui/Choice';
import { MonoLabel } from '@/ui/MonoLabel';
import { Body, Notice } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { gearPhotoUrl, GearError, uploadGearPhoto } from './api';
import { CATEGORIES, type GearCategory, type GearItem, type GearItemInput } from './types';

const itemFormSchema = z.object({
  name: z.string().trim().min(1, 'material.admin.form.nameRequired'),
  category: z.enum(CATEGORIES as [GearCategory, ...GearCategory[]]),
  // Typed as text: an integer of at least 1.
  quantity: z
    .string()
    .trim()
    .refine((v) => /^\d+$/.test(v) && Number(v) >= 1, 'material.admin.form.quantityInvalid'),
  notes: z.string(),
  photoPath: z.string().nullable(),
  // Outing gear catalog entry this item lends (e.g. "iceAxe"), or null.
  catalogKey: z.string().nullable(),
});

type ItemFormValues = z.infer<typeof itemFormSchema>;

type Props = {
  userId: string;
  /** The item being edited, or null for a new one. */
  item: GearItem | null;
  onSubmit: (input: GearItemInput) => Promise<void>;
  onCancel: () => void;
};

export function ItemForm({ userId, item, onSubmit, onCancel }: Props) {
  const { t, i18n } = useTranslation();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, setValue, formState } = useForm<ItemFormValues>({
    resolver: zodResolver(itemFormSchema),
    defaultValues: {
      name: item?.name ?? '',
      category: item?.category ?? 'other',
      quantity: item ? String(item.total_qty) : '1',
      notes: item?.notes ?? '',
      photoPath: item?.photo_path ?? null,
      catalogKey: item?.catalog_key ?? null,
    },
  });
  const photoPath = useWatch({ control, name: 'photoPath' });
  const photo = gearPhotoUrl(photoPath);

  const choosePhoto = async () => {
    setError(null);
    const [uri] = await pickPhotos(1);
    if (!uri) return;
    setUploading(true);
    try {
      setValue('photoPath', await uploadGearPhoto(userId, uri), { shouldDirty: true });
    } catch (e) {
      setError(e instanceof GearError ? e.key : 'common.error');
    } finally {
      setUploading(false);
    }
  };

  const submit = handleSubmit(async (v) => {
    setError(null);
    try {
      await onSubmit({
        name: v.name,
        category: v.category,
        total_qty: Number(v.quantity),
        notes: v.notes.trim(),
        photo_path: v.photoPath,
        catalog_key: v.catalogKey,
      });
    } catch (e) {
      setError(e instanceof GearError ? e.key : 'common.error');
    }
  });

  const err = (m?: string) => (m ? t(m) : undefined);

  return (
    <View style={styles.card}>
      <Body accessibilityRole="header" style={styles.heading}>
        {t(item ? 'material.admin.form.editTitle' : 'material.admin.form.newTitle')}
      </Body>
      <Controller
        control={control}
        name="name"
        render={({ field, fieldState }) => (
          <TextField
            label={t('material.admin.form.name')}
            value={field.value}
            onChangeText={field.onChange}
            error={err(fieldState.error?.message)}
          />
        )}
      />
      <Controller
        control={control}
        name="category"
        render={({ field }) => (
          <SegmentedChoice
            label={t('material.admin.form.category')}
            options={CATEGORIES.map((c) => ({ value: c, label: t(`material.categories.${c}`) }))}
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />
      <Controller
        control={control}
        name="quantity"
        render={({ field, fieldState }) => (
          <TextField
            label={t('material.admin.form.quantity')}
            value={field.value}
            onChangeText={field.onChange}
            keyboardType="number-pad"
            inputMode="numeric"
            error={err(fieldState.error?.message)}
          />
        )}
      />
      <Controller
        control={control}
        name="notes"
        render={({ field }) => (
          <TextField
            label={t('material.admin.form.notes')}
            value={field.value}
            onChangeText={field.onChange}
            multiline
            textAlignVertical="top"
            style={styles.notes}
          />
        )}
      />
      <Controller
        control={control}
        name="catalogKey"
        render={({ field }) => (
          <View style={styles.catalog}>
            <MonoLabel size={11}>{t('material.admin.form.catalogKey')}</MonoLabel>
            <Body style={styles.hint}>{t('material.admin.form.catalogKeyHint')}</Body>
            {GEAR_GROUPS.map((g) => (
              <SegmentedChoice<string>
                key={g.key}
                label={t(`events.gearCatalog.groups.${g.key}`)}
                options={sortedGearKeys(g.items, t, i18n.language).map((k) => ({ value: k, label: t(`events.gearCatalog.items.${k}`) }))}
                value={field.value ?? ''}
                onChange={(k) => field.onChange(k === field.value ? null : k)}
              />
            ))}
          </View>
        )}
      />
      <View style={styles.photoRow}>
        {photo ? (
          <Image source={{ uri: photo }} style={styles.thumb} accessibilityLabel={t('material.admin.form.photo')} />
        ) : null}
        <View style={styles.actions}>
          <Button
            label={t(photo ? 'material.admin.form.changePhoto' : 'material.admin.form.addPhoto')}
            variant="outline"
            onPress={choosePhoto}
            loading={uploading}
          />
          {photo ? (
            <Button
              label={t('material.admin.form.removePhoto')}
              variant="ghost"
              onPress={() => setValue('photoPath', null, { shouldDirty: true })}
              disabled={uploading}
            />
          ) : null}
        </View>
      </View>

      {error ? <Notice tone="error">{t(error)}</Notice> : null}
      <View style={styles.actions}>
        <Button label={t('common.save')} onPress={() => submit()} loading={formState.isSubmitting} disabled={uploading} />
        <Button label={t('common.cancel')} variant="ghost" onPress={onCancel} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: space.lg,
    gap: space.md,
  },
  heading: { fontWeight: '600' },
  notes: { minHeight: 96, paddingVertical: space.sm },
  catalog: { gap: space.sm },
  hint: { fontSize: 14, color: colors.sub },
  photoRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.md },
  thumb: { width: 120, height: 120, borderRadius: radius.sm, backgroundColor: colors.tint },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
