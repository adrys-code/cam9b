import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { MonoLabel } from '@/ui/MonoLabel';
import { StatsStrip } from '@/ui/StatsStrip';
import { Body, Notice } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

import { TreasuryError } from './api';
import type { TreasuryStart, YearSummary } from './ledger';
import { centsToInput, formatCents, parseEuros } from './money';
import { MonthlyFlow } from './MonthlyFlow';

type Props = {
  summary: YearSummary;
  /** The treasury's first year: its opening balance is typed in, later years carry it over. */
  startYear: number;
  start: TreasuryStart | null;
  currentYear: number;
  onSaveStart: (start: TreasuryStart) => Promise<void>;
};

/** The year at a glance: balances, the opening balance, totals by category and the monthly flow. */
export function TreasurySummary({ summary, startYear, start, currentYear, onSaveStart }: Props) {
  const { t } = useTranslation();
  const isFirst = summary.year === startYear;
  const stats = [
    { label: t('treasury.stats.opening'), value: formatCents(summary.openingCents) },
    { label: t('treasury.stats.income'), value: formatCents(summary.incomeCents) },
    { label: t('treasury.stats.expenses'), value: formatCents(summary.expenseCents) },
    {
      label: t(summary.year >= currentYear ? 'treasury.stats.balance' : 'treasury.stats.closing'),
      value: formatCents(summary.closingCents),
    },
  ];

  return (
    <View style={styles.wrap}>
      <StatsStrip stats={stats} />
      {isFirst ? (
        <OpeningBalance year={summary.year} start={start} onSave={onSaveStart} />
      ) : (
        <MonoLabel tone="muted" size={11}>
          {t('treasury.opening.carried', { year: summary.year - 1 })}
        </MonoLabel>
      )}
      {summary.feeYearsWithoutAmount.length > 0 ? (
        <Notice tone="error">{t('treasury.fees.missingAmount', { years: summary.feeYearsWithoutAmount.join(', ') })}</Notice>
      ) : null}

      <Text accessibilityRole="header" style={styles.heading}>
        {t('treasury.byCategory.title')}
      </Text>
      {summary.byCategory.length === 0 ? <Body>{t('treasury.empty')}</Body> : null}
      <View>
        {summary.byCategory.map((c) => (
          <View key={c.category} testID={`category-${c.category}`} style={styles.catRow}>
            <View style={styles.catMain}>
              <Text style={styles.catName}>{t(`treasury.categories.${c.category}`)}</Text>
              <Text style={styles.catNet}>{formatCents(c.incomeCents - c.expenseCents, { sign: true })}</Text>
            </View>
            <MonoLabel tone="muted" size={11}>
              {[
                c.incomeCents ? `${t('treasury.stats.income')} ${formatCents(c.incomeCents)}` : null,
                c.expenseCents ? `${t('treasury.stats.expenses')} ${formatCents(c.expenseCents)}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </MonoLabel>
            {c.category === 'fees' ? (
              <MonoLabel tone="muted" size={11}>
                {t('treasury.fees.auto')}
              </MonoLabel>
            ) : null}
          </View>
        ))}
      </View>

      <Text accessibilityRole="header" style={styles.heading}>
        {t('treasury.monthly.title')}
      </Text>
      <MonthlyFlow months={summary.months} />
    </View>
  );
}

function OpeningBalance({ year, start, onSave }: { year: number; start: TreasuryStart | null; onSave: Props['onSaveStart'] }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [startYear, setStartYear] = useState(String(start?.year ?? year));
  const [amount, setAmount] = useState(start ? centsToInput(start.openingCents) : '');
  const [errors, setErrors] = useState<{ year?: string; amount?: string }>({});
  const [message, setMessage] = useState<{ key: string; tone: 'error' | 'success' } | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const y = Number(startYear);
    const cents = parseEuros(amount, { allowNegative: true });
    const next = {
      year: Number.isInteger(y) && y >= 2000 && y <= 2100 ? undefined : t('treasury.opening.errors.year'),
      amount: cents === null ? t('treasury.opening.errors.amount') : undefined,
    };
    setErrors(next);
    if (next.year || next.amount || cents === null) return;
    setBusy(true);
    setMessage(null);
    try {
      await onSave({ year: y, openingCents: cents });
      setMessage({ key: 'treasury.opening.saved', tone: 'success' });
      setOpen(false);
    } catch (e) {
      setMessage({ key: e instanceof TreasuryError ? e.key : 'common.error', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.opening}>
      <MonoLabel tone="muted" size={11}>
        {t('treasury.opening.hint')}
      </MonoLabel>
      {open ? (
        <Card>
          <TextField label={t('treasury.opening.startYear')} value={startYear} onChangeText={setStartYear} keyboardType="number-pad" error={errors.year} />
          <TextField label={t('treasury.opening.amount')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" error={errors.amount} />
          <View style={styles.buttons}>
            <Button label={t('treasury.opening.save')} onPress={save} loading={busy} />
            <Button label={t('treasury.form.cancel')} variant="ghost" onPress={() => setOpen(false)} disabled={busy} />
          </View>
        </Card>
      ) : (
        <View style={styles.buttons}>
          <Button label={t('treasury.opening.edit')} variant="outline" compact onPress={() => setOpen(true)} />
        </View>
      )}
      {message ? <Notice tone={message.tone}>{t(message.key)}</Notice> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  heading: { fontFamily: fonts.condensed, fontSize: 22, textTransform: 'uppercase', color: colors.ink, marginTop: space.md },
  catRow: { paddingVertical: space.sm, borderBottomWidth: 1, borderBottomColor: colors.hairline, gap: 2 },
  catMain: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space.sm, flexWrap: 'wrap' },
  catName: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.ink, flexShrink: 1 },
  catNet: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.ink },
  opening: { gap: space.sm },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
