import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { TextField } from '@/ui/TextField';

const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** Records a payment: date (defaults to the given day) and an optional note. */
export function FeeForm({
  initialDate,
  onSubmit,
  onCancel,
}: {
  initialDate: string;
  onSubmit: (v: { paidOn: string; note: string }) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [paidOn, setPaidOn] = useState(initialDate);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);

  return (
    <View style={styles.form}>
      <TextField
        label={t('membership.fees.paidOnLabel')}
        value={paidOn}
        onChangeText={setPaidOn}
        autoCapitalize="none"
        error={error}
      />
      <TextField label={t('membership.fees.note')} value={note} onChangeText={setNote} />
      <View style={styles.actions}>
        <Button
          label={t('membership.fees.savePayment')}
          onPress={() => {
            const date = paidOn.trim();
            if (!DATE.test(date)) {
              setError(t('membership.fees.errors.date'));
              return;
            }
            onSubmit({ paidOn: date, note: note.trim() });
          }}
        />
        <Button label={t('common.cancel')} variant="ghost" onPress={onCancel} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.sm },
  actions: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
});
