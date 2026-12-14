import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { colors, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { SegmentedChoice } from '@/ui/Choice';
import { Body } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

import { eurosToCents, formatEuros, type FeeYear } from './fees';

/**
 * Year selector for the fees, the year's amount (editable), and "Open <next year>".
 * Options: the years that have an amount, the current year and the selected one.
 */
export function FeeYearPanel({
  years,
  year,
  currentYear,
  onSelectYear,
  onSaveAmount,
}: {
  years: FeeYear[];
  year: number;
  currentYear: number;
  onSelectYear: (year: number) => void;
  onSaveAmount: (year: number, amountCents: number) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<{ year: number; text: string; error?: string } | null>(null);
  const options = [...new Set([...years.map((y) => y.year), currentYear, year])].sort((a, b) => a - b);
  const amount = years.find((y) => y.year === year)?.amountCents;
  const next = currentYear + 1;
  const editingThis = editing?.year === year ? editing : null;

  const startEditing = (y: number) => {
    const cents = years.find((f) => f.year === y)?.amountCents;
    setEditing({ year: y, text: cents === undefined ? '' : String(cents / 100).replace('.', ',') });
  };

  return (
    <View style={styles.panel}>
      <SegmentedChoice
        label={t('membership.fees.year')}
        options={options.map((y) => ({ value: String(y), label: String(y) }))}
        value={String(year)}
        onChange={(v) => onSelectYear(Number(v))}
      />
      <Body style={{ fontWeight: '600' }}>
        {`${t('membership.fees.title', { year })}: ${amount === undefined ? t('membership.fees.noAmount') : formatEuros(amount)}`}
      </Body>
      {editingThis ? (
        <View style={styles.row}>
          <TextField
            label={t('membership.fees.amount')}
            value={editingThis.text}
            onChangeText={(text) => setEditing({ year, text })}
            keyboardType="decimal-pad"
            error={editingThis.error}
          />
          <View style={styles.row}>
            <Button
              label={t('membership.fees.saveAmount')}
              onPress={async () => {
                const cents = eurosToCents(editingThis.text);
                if (cents === null) {
                  setEditing({ ...editingThis, error: t('membership.fees.errors.amount') });
                  return;
                }
                if (await onSaveAmount(year, cents)) setEditing(null);
              }}
            />
            <Button label={t('common.cancel')} variant="ghost" onPress={() => setEditing(null)} />
          </View>
        </View>
      ) : (
        <View style={styles.row}>
          <Button label={t('membership.fees.editAmount')} variant="outline" onPress={() => startEditing(year)} />
          {options.includes(next) ? null : (
            <Button
              label={t('membership.fees.openYear', { year: next })}
              variant="outline"
              onPress={() => {
                onSelectYear(next);
                startEditing(next);
              }}
            />
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: colors.tint, borderRadius: radius.panel, padding: space.md, gap: space.sm },
  row: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap', alignItems: 'flex-end' },
});
