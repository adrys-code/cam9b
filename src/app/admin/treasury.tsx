import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';

import { AdminTabs } from '@/admin/AdminTabs';
import { utcToMadridParts } from '@/events/dates';
import { useNowYear } from '@/events/useNowYear';
import { useLoader } from '@/lib/useLoader';
import { useNow } from '@/lib/useNow';
import { getCatalogue, listFeeYears, listMembersWithFees, setFee, setFeeYear, type MemberWithFee } from '@/membership/fees';
import { HandlingFeePanel } from '@/membership/HandlingFeePanel';
import { listLicences } from '@/membership/memberForm';
import { colors, fonts, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { SegmentedChoice } from '@/ui/Choice';
import { confirm } from '@/ui/confirm';
import { MonoLabel } from '@/ui/MonoLabel';
import { Screen } from '@/ui/Screen';
import { SubTabs } from '@/ui/SubTabs';
import { Notice, Title } from '@/ui/Text';

import {
  deleteMovement,
  getTreasuryStart,
  listFeeIncome,
  listShopIncome,
  listMovements,
  receiptUrl,
  setTreasuryStart,
  TreasuryError,
  uploadReceipt,
} from '@/treasury/api';
import { buildEntries, treasuryStartYear, treasuryYears, yearSummary, type Movement, type TreasuryStart } from '@/treasury/ledger';
import { FeesChecklist } from '@/treasury/FeesChecklist';
import { InitFiscalYear } from '@/treasury/InitFiscalYear';
import { LicencePricesPanel } from '@/treasury/LicencePricesPanel';
import { licenceCollections, licenceLedger } from '@/treasury/licenceLedger';
import { LicencesLedger } from '@/treasury/LicencesLedger';
import { formatCents } from '@/treasury/money';
import { MovementForm } from '@/treasury/MovementForm';
import { MovementList } from '@/treasury/MovementList';
import { openReport, pageFontFaces, reportHtml, reportTitle, shareReportPdf } from '@/treasury/report';
import { TreasurySummary } from '@/treasury/TreasurySummary';

/** The page's sections (`?s=`): the year at a glance, the movements to add and edit, and who paid the fee. */
const SECTIONS = [
  { value: 'resum', label: 'summary' },
  { value: 'moviments', label: 'movements' },
  { value: 'quotes', label: 'fees' },
  { value: 'llicencies', label: 'licences' },
] as const;
type Section = (typeof SECTIONS)[number]['value'];
type Filter = 'all' | 'income' | 'expense';
type Message = { key: string; tone: 'error' | 'success' };

const firstParam = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const parseSection = (v: string | undefined): Section => SECTIONS.find((s) => s.value === v)?.value ?? 'resum';

/**
 * Tresoreria (admins only, like the whole /admin area; the database refuses everyone else too).
 * One fiscal year at a time (`?y=`): balances carried over from the previous year, totals by
 * category, the monthly cash flow, the movements, and the printable report for "Save as PDF".
 */
export default function TreasuryScreen() {
  const { t, i18n } = useTranslation();
  const params = useLocalSearchParams<{ s?: string; y?: string }>();
  const section = parseSection(firstParam(params.s));
  const nowYear = useNowYear();
  const nowMs = useNow();
  const today = nowMs === null ? null : utcToMadridParts(new Date(nowMs).toISOString()).date;

  const { data: movements, reload: reloadMovements } = useLoader(listMovements);
  const { data: fees, reload: reloadFees } = useLoader(listFeeIncome);
  const { data: sales } = useLoader(listShopIncome);
  const { data: start, reload: reloadStart } = useLoader(getTreasuryStart);
  const { data: feeYears, reload: reloadFeeYears } = useLoader(listFeeYears);

  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [initialised, setInitialised] = useState<number | null>(null);

  const loaded = movements !== undefined && fees !== undefined && sales !== undefined && start !== undefined && feeYears !== undefined && nowYear !== undefined;
  const entries = useMemo(() => (movements && fees ? buildEntries(movements, fees, sales ?? []) : []), [movements, fees, sales]);
  const startYear = loaded ? treasuryStartYear(start, entries, nowYear) : null;
  const years = startYear !== null && nowYear !== undefined ? treasuryYears(startYear, entries, nowYear, (feeYears ?? []).map((f) => f.year)) : [];
  // One step past the last fiscal year is always reachable: that is where the next one is initialised.
  const newYear = years.length > 0 ? years[years.length - 1] + 1 : null;
  const asked = Number(firstParam(params.y));
  const year = years.includes(asked) || asked === newYear ? asked : (nowYear ?? null);
  const isNewYear = year !== null && year === newYear;
  // Quotes: the year's members, fetched only on that tab.
  const fetchFeeMembers = useCallback(() => (section === 'quotes' && year !== null ? listMembersWithFees(year) : Promise.resolve(undefined)), [section, year]);
  const { data: feeMembers, reload: reloadFeeMembers } = useLoader(fetchFeeMembers);
  // Llicències: each soci's licence choice for the year, with what they owe (the year's prices, set in Quotes).
  const fetchLedger = useCallback(async () => {
    if (section !== 'llicencies' || year === null) return undefined;
    const [members, licences, catalogue] = await Promise.all([listMembersWithFees(year), listLicences(year), getCatalogue(year)]);
    return licenceLedger(year, members, licences, catalogue);
  }, [section, year]);
  const { data: ledger } = useLoader(fetchLedger);
  // …and the licence parts paid online with the fee: collected for FEEC/FEDME, not club income.
  const collections = useMemo(() => (fees && year !== null ? licenceCollections(year, fees) : undefined), [fees, year]);
  const summary = useMemo(() => (loaded && year !== null ? yearSummary(year, start, entries) : null), [loaded, year, start, entries]);

  const setYear = (y: number) => {
    setEditing(null);
    setMessage(null);
    setInitialised(null);
    router.setParams({ y: String(y) });
  };

  const onSaved = useCallback(() => {
    setEditing(null);
    setMessage({ key: 'treasury.movements.saved', tone: 'success' });
    reloadMovements();
  }, [reloadMovements]);

  const onInitYear = async (y: number, feeCents: number) => {
    await setFeeYear(y, feeCents);
    reloadFeeYears();
    setInitialised(y);
  };

  const onToggleFee = async (m: MemberWithFee, paid: boolean) => {
    if (year === null) return;
    if (paid) await setFee(m.id, year, true, { paidOn: today ?? `${year}-01-01` });
    else await setFee(m.id, year, false);
    reloadFeeMembers();
    reloadFees();
  };

  const onSaveFeeAmount = async (y: number, cents: number) => {
    try {
      await setFeeYear(y, cents);
      reloadFeeYears();
      reloadFees();
      return true;
    } catch {
      setMessage({ key: 'common.error', tone: 'error' });
      return false;
    }
  };

  const onSaveStart = async (next: TreasuryStart) => {
    await setTreasuryStart(next);
    reloadStart();
    if (next.year !== year) router.setParams({ y: String(next.year) });
  };

  const onDelete = async (m: Movement) => {
    const ok = await confirm(t('treasury.movements.confirmDelete', { concept: m.concept, amount: formatCents(m.amountCents) }));
    if (!ok) return;
    setBusyId(m.id);
    setMessage(null);
    try {
      await deleteMovement(m);
      setMessage({ key: 'treasury.movements.deleted', tone: 'success' });
      reloadMovements();
    } catch (e) {
      setMessage({ key: e instanceof TreasuryError ? e.key : 'common.error', tone: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const onOpenReceipt = async (m: Movement) => {
    if (!m.receiptPath) return;
    // Open the tab inside the click, then point it at the signed URL (or popup blockers step in).
    const tab = Platform.OS === 'web' ? window.open('', '_blank') : null;
    const url = await receiptUrl(m.receiptPath);
    if (!url) {
      tab?.close();
      setMessage({ key: 'common.error', tone: 'error' });
      return;
    }
    if (tab) tab.location.href = url;
    else if (Platform.OS === 'web') window.location.href = url;
    else await Linking.openURL(url);
  };

  const exportPdf = () => {
    if (!summary || !today) return;
    if (Platform.OS !== 'web') {
      // Phone: an A4 PDF to save or send from the share sheet (generic font fallbacks).
      const html = reportHtml({ summary, t, lang: i18n.language, generatedOn: today, fontFaceCss: '', toolbar: false });
      setMessage(null);
      shareReportPdf(html, reportTitle(t, summary.year)).catch(() => setMessage({ key: 'treasury.report.failed', tone: 'error' }));
      return;
    }
    const html = reportHtml({ summary, t, lang: i18n.language, generatedOn: today, fontFaceCss: pageFontFaces(document) });
    if (!openReport(html)) setMessage({ key: 'treasury.report.blocked', tone: 'error' });
  };

  const defaultDate = year !== null && today && today.startsWith(String(year)) ? today : `${year}-01-01`;
  const shown = summary ? summary.entries.filter((e) => filter === 'all' || e.kind === filter) : [];
  const formProps = {
    defaultDate,
    minDate: `${startYear}-01-01`,
    onUploadReceipt: (date: string, file: Parameters<typeof uploadReceipt>[1]) => uploadReceipt(Number(date.slice(0, 4)) || (year ?? 0), file),
    onSaved,
    onCancel: () => setEditing(null),
  };

  return (
    <Screen maxWidth={720}>
      <AdminTabs />
      <Title>{t('treasury.title')}</Title>

      {summary && year !== null ? (
        <>
          <View style={styles.yearBar}>
            <View style={styles.stepper} accessibilityRole="toolbar" accessibilityLabel={t('treasury.year.label')}>
              <Button
                label="←"
                accessibilityLabel={t('treasury.year.previous', { year: year - 1 })}
                variant="outline"
                compact
                disabled={!years.includes(year - 1)}
                onPress={() => setYear(year - 1)}
              />
              <View style={styles.yearText}>
                <MonoLabel tone="muted" size={11}>
                  {t('treasury.year.label')}
                </MonoLabel>
                <Text style={styles.year}>{year}</Text>
              </View>
              <Button
                label="→"
                accessibilityLabel={t('treasury.year.next', { year: year + 1 })}
                variant="outline"
                compact
                disabled={!years.includes(year + 1) && year + 1 !== newYear}
                onPress={() => setYear(year + 1)}
              />
            </View>
            {!isNewYear ? (
              <View style={styles.export}>
                <Button label={t('treasury.report.export')} variant="accent" compact onPress={exportPdf} />
              </View>
            ) : null}
          </View>
          {initialised === year ? <Notice tone="success">{t('treasury.year.init.done', { year })}</Notice> : null}

          {isNewYear ? (
            <InitFiscalYear year={year} onInit={onInitYear} />
          ) : (
            <>
              <SubTabs
                label={t('treasury.sections.label')}
                value={section}
                onChange={(s) => {
                  setEditing(null);
                  setMessage(null);
                  router.setParams({ s });
                }}
                tabs={SECTIONS.map(({ value, label }) => ({ value, label: t(`treasury.sections.${label}`) }))}
              />
              {message ? <Notice tone={message.tone}>{t(message.key)}</Notice> : null}

              {section === 'resum' ? (
                <TreasurySummary summary={summary} startYear={startYear ?? year} start={start ?? null} currentYear={nowYear ?? year} onSaveStart={onSaveStart} />
              ) : section === 'llicencies' ? (
                <LicencesLedger ledger={ledger} collections={collections} />
              ) : section === 'quotes' ? (
                <View style={styles.quotes}>
                  <FeesChecklist year={year} members={feeMembers} feeYears={feeYears ?? []} onToggle={onToggleFee} onSaveAmount={onSaveFeeAmount} />
                  <LicencePricesPanel year={year} />
                  <HandlingFeePanel />
                </View>
              ) : (
                <View style={styles.movements}>
                  <Text accessibilityRole="header" style={styles.heading}>
                    {t('treasury.movements.title', { year })}
                  </Text>
                  {editing === 'new' ? (
                    <MovementForm {...formProps} />
                  ) : (
                    <View style={styles.row}>
                      <Button
                        label={t('treasury.movements.add')}
                        onPress={() => {
                          setMessage(null);
                          setEditing('new');
                        }}
                      />
                    </View>
                  )}
                  <SegmentedChoice
                    label={t('treasury.movements.filter.label')}
                    inline
                    value={filter}
                    onChange={setFilter}
                    options={(['all', 'income', 'expense'] as const).map((f) => ({ value: f, label: t(`treasury.movements.filter.${f}`) }))}
                  />
                  <MovementList
                    entries={shown}
                    editingId={editing === 'new' ? null : editing}
                    renderEditor={(m) => <MovementForm key={m.id} movement={m} {...formProps} />}
                    onEdit={(m) => {
                      setMessage(null);
                      setEditing(m.id);
                    }}
                    onDelete={onDelete}
                    onOpenReceipt={onOpenReceipt}
                    busyId={busyId}
                  />
                </View>
              )}
            </>
          )}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  quotes: { gap: space.lg },
  yearBar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  yearText: { alignItems: 'center' },
  year: { fontFamily: fonts.display, fontSize: 40, lineHeight: 40, color: colors.ink },
  export: { flexDirection: 'row' },
  movements: { gap: space.md },
  heading: { fontFamily: fonts.condensed, fontSize: 22, textTransform: 'uppercase', color: colors.ink, marginTop: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
