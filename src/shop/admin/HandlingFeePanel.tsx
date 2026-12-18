import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useLoader } from '@/lib/useLoader';
import { eurosToCents, formatEuros, getHandlingFee, setHandlingFee } from '@/membership/fees';
import { colors, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Body, Notice } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

/** The most the database accepts (100 €). */
const MAX_CENTS = 10000;

/**
 * Admin › Botiga › Recollida: the optional handling fee («Despeses de gestió») added to Botiga
 * orders paid online, as its own line of the order (shown in the cart before paying, and in the
 * order's total). Never added to the membership fee. 0 = none (the default). Same setting and RPC
 * as before (payment_settings.handling_fee_cents, set_handling_fee).
 */
export function HandlingFeePanel() {
  const { t } = useTranslation();
  const { data: cents, reload } = useLoader(getHandlingFee);
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | undefined>();
  const [saved, setSaved] = useState(false);
  if (cents === undefined) return null;

  const save = async () => {
    const value = eurosToCents(text ?? '');
    if (value === null || value > MAX_CENTS) {
      setError(t('treasury.fees.handling.error'));
      return;
    }
    try {
      await setHandlingFee(value);
      setText(null);
      setError(undefined);
      setSaved(true);
      reload();
    } catch {
      setError(t('common.error'));
    }
  };

  return (
    <View style={styles.panel}>
      <Body style={{ fontWeight: '600' }}>
        {`${t('treasury.fees.handling.title')}: ${cents > 0 ? formatEuros(cents) : t('treasury.fees.handling.none')}`}
      </Body>
      <Body style={{ color: colors.sub }}>{t('treasury.fees.handling.help')}</Body>
      {text !== null ? (
        <View style={styles.row}>
          <TextField
            label={t('membership.fees.amount')}
            value={text}
            onChangeText={(v) => {
              setText(v);
              setError(undefined);
            }}
            keyboardType="decimal-pad"
            error={error}
          />
          <View style={styles.row}>
            <Button label={t('treasury.fees.handling.save')} onPress={save} />
            <Button label={t('common.cancel')} variant="ghost" onPress={() => setText(null)} />
          </View>
        </View>
      ) : (
        <View style={styles.row}>
          <Button
            label={t('treasury.fees.handling.edit')}
            variant="outline"
            onPress={() => {
              setSaved(false);
              setText(String(cents / 100).replace('.', ','));
            }}
          />
        </View>
      )}
      {saved ? <Notice tone="success">{t('treasury.fees.handling.saved')}</Notice> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: colors.tint, borderRadius: radius.panel, padding: space.md, gap: space.sm },
  row: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap', alignItems: 'flex-end' },
});
