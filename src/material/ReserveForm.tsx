import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { colors, fonts, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Body, Notice } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

import { GearError } from './api';
import { formatDay } from './dates';

function qtySchema(max: number) {
  return z.object({
    qty: z
      .string()
      .trim()
      .refine((v) => /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= max, 'material.form.qtyRange'),
  });
}

type Values = { qty: string };

type Props = {
  itemName: string;
  /** Free units for the dates: the most that can be reserved. */
  max: number;
  from: string;
  to: string;
  onSubmit: (qty: number) => Promise<void>;
  onCancel: () => void;
};

export function ReserveForm({ itemName, max, from, to, onSubmit, onCancel }: Props) {
  const { t } = useTranslation();
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<Values>({
    resolver: zodResolver(qtySchema(max)),
    defaultValues: { qty: '1' },
  });

  const submit = handleSubmit(async (v) => {
    setErrorKey(null);
    try {
      await onSubmit(Number(v.qty));
    } catch (e) {
      setErrorKey(e instanceof GearError ? e.key : 'common.error');
    }
  });

  return (
    <View style={styles.form}>
      <Body style={styles.heading}>{t('material.form.title', { name: itemName })}</Body>
      <Notice>{t('material.form.range', { from: formatDay(from), to: formatDay(to) })}</Notice>
      <Controller
        control={control}
        name="qty"
        render={({ field, fieldState }) => (
          <TextField
            label={t('material.form.qty')}
            value={field.value}
            onChangeText={field.onChange}
            keyboardType="number-pad"
            error={fieldState.error?.message ? t(fieldState.error.message, { max }) : undefined}
          />
        )}
      />
      {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
      <View style={styles.buttons}>
        <Button label={t('material.form.confirm')} onPress={() => submit()} loading={formState.isSubmitting} />
        <Button label={t('common.cancel')} variant="ghost" onPress={onCancel} disabled={formState.isSubmitting} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.sm, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.md },
  heading: { fontFamily: fonts.bodySemiBold },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
