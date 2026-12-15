import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, space } from '@/theme/tokens';
import { MonoLabel } from '@/ui/MonoLabel';

import { monthName } from './labels';
import type { MonthFlow } from './ledger';
import { formatCents } from './money';

/**
 * Monthly cash flow: one row per month with an ink bar for income and a mustard bar for expenses
 * (scaled to the busiest month), the amounts under them and the balance at the month's end. Rows
 * stack, so it fits a 360 px phone without a wide table.
 */
export function MonthlyFlow({ months }: { months: MonthFlow[] }) {
  const { t, i18n } = useTranslation();
  const max = Math.max(1, ...months.flatMap((m) => [m.incomeCents, m.expenseCents]));
  const pct = (c: number) => `${Math.max(c > 0 ? 1 : 0, Math.round((c / max) * 100))}%` as const;
  return (
    <View style={styles.list}>
      <MonoLabel tone="muted" size={11}>
        {t('treasury.monthly.legend')}
      </MonoLabel>
      {months.map((m) => {
        const name = monthName(m.month, i18n.language);
        const empty = m.incomeCents === 0 && m.expenseCents === 0;
        return (
          <View key={m.month} testID={`month-${m.month}`} style={styles.row}>
            <MonoLabel size={11} style={styles.month}>
              {name}
            </MonoLabel>
            <View style={styles.bars}>
              <View style={styles.track}>
                <View style={[styles.bar, styles.income, { width: pct(m.incomeCents) }]} />
              </View>
              <View style={styles.track}>
                <View style={[styles.bar, styles.expense, { width: pct(m.expenseCents) }]} />
              </View>
              {empty ? null : (
                <View style={styles.amounts}>
                  {m.incomeCents > 0 ? <Text style={styles.amount}>{formatCents(m.incomeCents, { sign: true })}</Text> : null}
                  {m.expenseCents > 0 ? <Text style={styles.amount}>{formatCents(-m.expenseCents)}</Text> : null}
                </View>
              )}
            </View>
            <View style={styles.balance} accessibilityLabel={`${t('treasury.monthly.balance')}: ${formatCents(m.balanceCents)}`}>
              <Text style={styles.balanceText}>{formatCents(m.balanceCents)}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 0 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  month: { width: 82 },
  bars: { flex: 1, gap: 3, minWidth: 0 },
  track: { height: 8, borderRadius: radius.pill, backgroundColor: colors.placeholder, overflow: 'hidden' },
  bar: { height: 8, borderRadius: radius.pill },
  income: { backgroundColor: colors.ink },
  expense: { backgroundColor: colors.mustard },
  amounts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.sm },
  amount: { fontFamily: fonts.mono, fontSize: 11, color: colors.muted },
  balance: { minWidth: 92, alignItems: 'flex-end' },
  balanceText: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.ink },
});
