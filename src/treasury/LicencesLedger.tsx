import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { saveCsv } from '@/admin/memberExport';
import { colors, fonts, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Chip } from '@/ui/Chip';
import { MonoLabel } from '@/ui/MonoLabel';
import { Body, Notice } from '@/ui/Text';

import { choiceLabel, ledgerCsv, type Ledger, type LicenceCollections } from './licenceLedger';
import { formatCents } from './money';

/**
 * Tresoreria → Llicències: one row per soci with what they owe for the year (licence choice,
 * federation part + CAM 9B fee = total) and whether the year's fee is ticked as paid (ticked in
 * Quotes), then the totals, a CSV for the treasurer, and the licence parts collected online
 * (Stripe): money the club holds for FEEC/FEDME and has to pay on to them.
 */
export function LicencesLedger({ ledger, collections }: { ledger: Ledger | undefined; collections?: LicenceCollections }) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  if (!ledger) return <Body>{t('common.loading')}</Body>;
  const labels = { clubOnly: t('treasury.licences.clubOnly'), undecided: t('treasury.licences.undecided') };
  const { totals } = ledger;

  const exportCsv = async () => {
    setFailed(false);
    try {
      const csv = ledgerCsv(ledger, {
        header: t('treasury.licences.csvHeader', { returnObjects: true }) as string[],
        ...labels,
        yes: t('common.yes'),
        no: t('common.no'),
        total: t('treasury.licences.total'),
      });
      await saveCsv(csv, `cam-9b-llicencies-${ledger.year}.csv`, Platform.OS);
    } catch {
      setFailed(true);
    }
  };

  return (
    <View style={styles.wrap}>
      <Body style={styles.muted}>{t('treasury.licences.intro', { year: ledger.year })}</Body>
      {!ledger.hasPrices ? <Notice>{t('treasury.licences.noPrices', { year: ledger.year })}</Notice> : null}
      <View style={styles.actions}>
        <Button label={t('treasury.licences.exportCsv')} variant="outline" compact onPress={() => void exportCsv()} />
      </View>
      {failed ? <Notice tone="error">{t('admin.export.failed')}</Notice> : null}
      {ledger.rows.length === 0 ? <Body>{t('membership.fees.noMembers')}</Body> : null}
      <View>
        {ledger.rows.map((r) => (
          <View key={r.id} style={styles.row} testID={`licence-row-${r.id}`}>
            <View style={styles.rowTop}>
              <Text style={styles.name}>{r.name}</Text>
              <Chip
                label={t(r.paid ? 'treasury.licences.paid' : 'treasury.licences.pending')}
                kind={r.paid ? 'success' : 'mustard'}
              />
            </View>
            <MonoLabel size={11} tone="muted">
              {choiceLabel(r.choice, labels)}
            </MonoLabel>
            {r.choice !== undefined && ledger.hasPrices ? (
              <Body>
                {r.choice
                  ? t('treasury.licences.breakdown', {
                      federation: formatCents(r.federationCents),
                      name: r.choice.federation.toUpperCase(),
                      club: formatCents(r.clubCents),
                      total: formatCents(r.totalCents),
                    })
                  : formatCents(r.totalCents)}
              </Body>
            ) : null}
          </View>
        ))}
      </View>
      <Card>
        <MonoLabel size={11}>{t('treasury.licences.totalsTitle', { year: ledger.year })}</MonoLabel>
        {[
          [t('treasury.licences.club'), totals.clubCents],
          ['FEEC', totals.federationCents.feec],
          ['FEDME', totals.federationCents.fedme],
          [t('treasury.licences.total'), totals.totalCents],
          [t('treasury.licences.paidTotal'), totals.paidCents],
        ].map(([label, cents]) => (
          <View key={label as string} style={styles.totalRow}>
            <Body>{label}</Body>
            <Text style={styles.amount}>{formatCents(cents as number)}</Text>
          </View>
        ))}
        <Body style={styles.muted}>
          {t('treasury.licences.counts', { members: totals.members, undecided: totals.undecided })}
        </Body>
      </Card>
      {collections ? <CollectedOnline collections={collections} /> : null}
    </View>
  );
}

/** The licence parts paid online with the fee, per licence, and what is owed to each federation. */
function CollectedOnline({ collections }: { collections: LicenceCollections }) {
  const { t } = useTranslation();
  return (
    <View testID="licence-collections">
      <Card>
        <MonoLabel size={11}>{t('treasury.licences.online.title', { year: collections.year })}</MonoLabel>
        <Body style={styles.muted}>{t('treasury.licences.online.intro')}</Body>
        {collections.lines.length === 0 ? <Body>{t('treasury.licences.online.none')}</Body> : null}
        {collections.lines.map((l) => (
          <View key={`${l.federation}:${l.code}`} style={styles.totalRow}>
            <Body>{`${l.federation.toUpperCase()} ${l.code} · ${l.count}`}</Body>
            <Body>{formatCents(l.cents)}</Body>
          </View>
        ))}
        {(['feec', 'fedme'] as const).map((f) => (
          <View key={f} style={styles.totalRow}>
            <Body>{t(`treasury.licences.online.owed.${f}`)}</Body>
            <Text style={styles.amount}>{formatCents(collections.owed[f])}</Text>
          </View>
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  muted: { color: colors.muted },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  row: { paddingVertical: space.md, borderBottomWidth: 1, borderBottomColor: colors.hairline, gap: 4 },
  rowTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  name: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.ink, flexShrink: 1 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space.sm },
  amount: { fontFamily: fonts.condensed, fontSize: 22, textTransform: 'uppercase', color: colors.ink },
});
