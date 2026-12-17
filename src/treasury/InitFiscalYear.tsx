import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Body, Notice } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

import { parseEuros } from './money';

/**
 * The year after the last fiscal year, shown when the admin steps forward past it. Initialising it
 * sets that year's members' fee (membership_fee_years), which also makes the year show up in
 * Socis to mark payments, and copies the previous year's licence prices (set_fee_year).
 */
export function InitFiscalYear({ year, onInit }: { year: number; onInit: (year: number, feeCents: number) => Promise<void> }) {
  const { t } = useTranslation();
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const cents = parseEuros(amount);
    if (cents === null) {
      setError(t('membership.fees.errors.amount'));
      return;
    }
    setError(undefined);
    setFailed(false);
    setBusy(true);
    try {
      await onInit(year, cents);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <View style={styles.body}>
        <Text accessibilityRole="header" style={styles.heading}>
          {t('treasury.year.init.title', { year })}
        </Text>
        <Body>{t('treasury.year.init.text', { year, previous: year - 1 })}</Body>
        <TextField
          label={t('treasury.year.init.fee', { year })}
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          error={error}
        />
        {failed ? <Notice tone="error">{t('common.error')}</Notice> : null}
        <View style={styles.row}>
          <Button label={t('treasury.year.init.button', { year })} onPress={save} loading={busy} />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.md },
  heading: { fontFamily: fonts.condensed, fontSize: 22, textTransform: 'uppercase', color: colors.ink },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
