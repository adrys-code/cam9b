import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useLoader } from '@/lib/useLoader';
import { getLicencePrices, setLicencePrices } from '@/membership/fees';
import { FEDERATIONS, LICENCE_CODES, type Federation, type LicenceCode, type LicencePrices } from '@/membership/licences';
import { colors, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { MonoLabel } from '@/ui/MonoLabel';
import { Body, Notice } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

import { centsToInput, formatCents, parseEuros } from './money';

type Key = `${Federation}:${LicenceCode}`;
type Draft = Record<Key, string>;

const keys = FEDERATIONS.flatMap((f) => LICENCE_CODES.map((c) => `${f}:${c}` as Key));
/** The most the database takes for one licence (100.000 €). */
const MAX_PRICE_CENTS = 10_000_000;

/**
 * Tresoreria → Quotes: the year's licence prices (the federation part of each FEEC/FEDME licence,
 * A to E, without the club quota). The member form shows them and the online payment charges them
 * plus the year's fee amount. Opening a year copies the previous year's; here the admin adjusts
 * them, all ten at once (set_licence_prices).
 */
export function LicencePricesPanel({ year }: { year: number }) {
  const { t } = useTranslation();
  const fetchPrices = useCallback(() => getLicencePrices(year), [year]);
  const { data: prices, reload } = useLoader(fetchPrices);
  const [draft, setDraft] = useState<{ year: number; text: Draft; errors: Partial<Record<Key, boolean>> } | null>(null);
  const [saved, setSaved] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  if (prices === undefined) return null;
  const editing = draft?.year === year ? draft : null;
  const fedName = (f: Federation) => t(`memberForm.federationShort.${f}`);

  const startEditing = () => {
    const text = Object.fromEntries(keys.map((k) => {
      const [f, c] = k.split(':') as [Federation, LicenceCode];
      return [k, prices ? centsToInput(prices[f][c]) : ''];
    })) as Draft;
    setSaved(null);
    setFailed(false);
    setDraft({ year, text, errors: {} });
  };

  const save = async () => {
    if (!editing) return;
    const errors: Partial<Record<Key, boolean>> = {};
    const next = { feec: {}, fedme: {} } as LicencePrices;
    for (const k of keys) {
      const [f, c] = k.split(':') as [Federation, LicenceCode];
      const cents = parseEuros(editing.text[k]);
      if (cents === null || cents > MAX_PRICE_CENTS) errors[k] = true;
      else next[f][c] = cents;
    }
    if (Object.keys(errors).length > 0) {
      setDraft({ ...editing, errors });
      return;
    }
    setBusy(true);
    setFailed(false);
    try {
      await setLicencePrices(year, next);
      setDraft(null);
      setSaved(year);
      reload();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.panel}>
      <Body style={{ fontWeight: '600' }}>{t('treasury.fees.licencePrices.title', { year })}</Body>
      <Body style={{ color: colors.sub }}>{t('treasury.fees.licencePrices.help', { year })}</Body>
      {editing ? (
        <>
          {FEDERATIONS.map((f) => (
            <View key={f} style={styles.group}>
              <MonoLabel size={11}>{fedName(f)}</MonoLabel>
              <View style={styles.fields}>
                {LICENCE_CODES.map((c) => {
                  const k: Key = `${f}:${c}`;
                  return (
                    <View key={k} style={styles.field}>
                      <TextField
                        label={t('treasury.fees.licencePrices.field', { federation: fedName(f), code: c })}
                        value={editing.text[k]}
                        onChangeText={(v) => setDraft({ ...editing, text: { ...editing.text, [k]: v }, errors: { ...editing.errors, [k]: false } })}
                        keyboardType="decimal-pad"
                        error={editing.errors[k] ? t('treasury.fees.licencePrices.error') : undefined}
                      />
                    </View>
                  );
                })}
              </View>
            </View>
          ))}
          {failed ? <Notice tone="error">{t('common.error')}</Notice> : null}
          <View style={styles.row}>
            <Button label={t('treasury.fees.licencePrices.save')} onPress={save} loading={busy} />
            <Button label={t('common.cancel')} variant="ghost" onPress={() => setDraft(null)} />
          </View>
        </>
      ) : (
        <>
          {prices ? (
            FEDERATIONS.map((f) => (
              <Body key={f}>
                {t('treasury.fees.licencePrices.line', {
                  federation: fedName(f),
                  prices: LICENCE_CODES.map((c) => `${c} ${formatCents(prices[f][c])}`).join(' · '),
                })}
              </Body>
            ))
          ) : (
            <Notice>{t('treasury.fees.licencePrices.none', { year })}</Notice>
          )}
          <View style={styles.row}>
            <Button label={t(prices ? 'treasury.fees.licencePrices.edit' : 'treasury.fees.licencePrices.set')} variant="outline" onPress={startEditing} />
          </View>
        </>
      )}
      {saved === year && !editing ? <Notice tone="success">{t('treasury.fees.licencePrices.saved')}</Notice> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: colors.tint, borderRadius: radius.panel, padding: space.md, gap: space.sm },
  group: { gap: space.xs },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  // Five per row on wide screens, two or three on phones.
  field: { flexGrow: 1, flexBasis: 110, maxWidth: 160 },
  row: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap', alignItems: 'flex-end' },
});
