import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useLoader } from '@/lib/useLoader';
import { colors, space } from '@/theme/tokens';
import { formatCents } from '@/treasury/money';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Chip } from '@/ui/Chip';
import { MonoLabel } from '@/ui/MonoLabel';
import { Body, Notice } from '@/ui/Text';

import { getMyFee, getOpenFeeYear } from './fees';
import { createCheckout, getOnlinePayment, openCheckout, type FeeQuote } from './onlinePayment';

/** 'YYYY-MM-DD' → 'DD/MM/YYYY'. */
const dmy = (iso: string) => iso.split('-').reverse().join('/');

/** How many times the card looks again for the webhook's tick after coming back from Stripe. */
const RECHECKS = 3;
const RECHECK_MS = 4000;

type Loaded = { year: number; paidOn: string | null; online: FeeQuote | null };

type Props = {
  userId: string;
  /** `?pagament=` on the profile, set by Stripe's return URLs. */
  paymentResult?: 'ok' | 'cancel';
};

/** What useFee hands to FeeCardView and FeeSummary: one load, one pay action. */
export type FeeState = {
  /** undefined while the fee state loads, or when Tresoreria has no year open (nothing to show). */
  data: Loaded | undefined;
  /** What Stripe would charge, when there is something to pay now (null otherwise). */
  payable: Extract<FeeQuote, { status: 'payable' }> | null;
  busy: boolean;
  failed: boolean;
  paymentResult?: 'ok' | 'cancel';
  pay: () => Promise<void>;
  /** Loads the state again (e.g. after the form changed the licence, hence the price). */
  reload: () => void;
  /** Tresoreria has no year open: there is no fee to show at all. */
  noYear: boolean;
};

/**
 * The fee state and the pay action behind FeeCard. The profile calls it once and shows the result
 * twice (summary at the top, full card in its tab): one load, one recheck loop, one checkout.
 */
export function useFee({ userId, paymentResult }: Props): FeeState {
  // Two loads: the fee state (quick queries) shows at once; the online quote (an Edge Function,
  // slow on a cold start) fills in the lines and the button when it lands. The server picks the
  // year itself; its quote only counts when it is for the year shown here.
  const fetchFee = useCallback(async () => {
    const year = await getOpenFeeYear();
    return year === null ? null : getMyFee(userId, year);
  }, [userId]);
  const { data: fee, reload: reloadFee } = useLoader(fetchFee);
  const { data: online, reload: reloadOnline } = useLoader(getOnlinePayment);
  const reload = useCallback(() => {
    reloadFee();
    reloadOnline();
  }, [reloadFee, reloadOnline]);
  const data: Loaded | undefined = fee
    ? { year: fee.year, paidOn: fee.paidOn, online: online && online.year === fee.year ? online : null }
    : undefined;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [rechecks, setRechecks] = useState(0);

  // Back from Stripe: the webhook may land a moment later, so look again a few times.
  const waiting = paymentResult === 'ok' && !!data && !data.paidOn && rechecks < RECHECKS;
  useEffect(() => {
    if (!waiting) return;
    const id = setTimeout(() => {
      setRechecks((n) => n + 1);
      reload();
    }, RECHECK_MS);
    return () => clearTimeout(id);
  }, [waiting, rechecks, reload]);

  const quote = data?.online;
  // Just back from a successful Checkout: no second «Pagar online» while the webhook is on its way.
  const payable = data && !data.paidOn && paymentResult !== 'ok' && quote?.status === 'payable' ? quote : null;

  const pay = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await openCheckout(await createCheckout());
      reload();
    } catch {
      setFailed(true);
      // Refused (e.g. paid or a SEPA payment found in flight meanwhile): show the current state.
      reload();
    } finally {
      setBusy(false);
    }
  };

  return { data, payable, busy, failed, paymentResult, pay, reload, noYear: fee === null };
}

/**
 * «Quota <year>» on a soci's profile, for the newest year opened in Tresoreria: paid (with the
 * date) or pending. When online payment is on (fee-checkout answers; Stripe configured) and there
 * is something to pay for that same year, it lists what Stripe will charge and offers «Pagar
 * online». Without Stripe it just shows the state. No year opened yet: no card.
 */
export function FeeCard(props: Props) {
  return <FeeCardView fee={useFee(props)} />;
}

/** FeeCard's look, for a state the caller already holds (see useFee). */
export function FeeCardView({ fee }: { fee: FeeState }) {
  const { t } = useTranslation();
  const { data, payable, busy, failed, paymentResult, pay } = fee;
  if (!data) return null;
  const { year } = data;
  const quote = data.online;

  return (
    <Card style={styles.card}>
      <MonoLabel>{t('membership.fees.title', { year })}</MonoLabel>
      {data.paidOn ? (
        <Notice tone="success">{t('membership.fees.paidOnDate', { date: dmy(data.paidOn) })}</Notice>
      ) : quote?.status === 'processing' ? (
        // A SEPA debit takes a few business days: no second payment meanwhile.
        <Notice>{t('membership.online.sepaProcessing')}</Notice>
      ) : (
        <Body style={styles.pending}>{t('membership.online.pending')}</Body>
      )}
      {paymentResult === 'ok' && !data.paidOn && quote?.status !== 'processing' ? <Notice>{t('membership.online.processing')}</Notice> : null}
      {paymentResult === 'ok' && data.paidOn ? <Notice tone="success">{t('membership.online.thanks')}</Notice> : null}
      {paymentResult === 'cancel' && !data.paidOn ? <Notice>{t('membership.online.cancelled')}</Notice> : null}
      {!data.paidOn && quote?.status === 'no_form' ? <Notice>{t('membership.online.needsForm', { year })}</Notice> : null}
      {payable ? (
        <>
          <View style={styles.lines}>
            {payable.lines.map((l) => (
              <View key={l.key} style={styles.line}>
                <Body style={styles.label}>{l.label}</Body>
                <Body>{formatCents(l.cents)}</Body>
              </View>
            ))}
            <View style={styles.line}>
              <Body style={[styles.label, styles.total]}>{t('membership.online.total')}</Body>
              <Body style={styles.total}>{formatCents(payable.totalCents)}</Body>
            </View>
          </View>
          {failed ? <Notice tone="error">{t('membership.online.error')}</Notice> : null}
          <View style={styles.actions}>
            <Button label={t('membership.online.pay')} variant="accent" compact loading={busy} disabled={busy} onPress={pay} />
          </View>
        </>
      ) : null}
    </Card>
  );
}

/**
 * The fee at a glance for the top of the profile: «Quota <year> pagada» or «… pendent» and, when
 * there is something to pay online, «Pagar <total>» (the same action as the card's button).
 */
export function FeeSummary({ fee }: { fee: FeeState }) {
  const { t } = useTranslation();
  const { data, payable, busy, pay } = fee;
  if (!data) return null;
  const { year } = data;
  const state = data.paidOn ? 'paid' : data.online?.status === 'processing' ? 'processing' : 'pending';
  const look = { paid: 'success', processing: 'outline', pending: 'mustard' } as const;
  const label = { paid: 'chipPaid', processing: 'chipProcessing', pending: 'chipPending' } as const;
  return (
    <View style={styles.summary} testID="fee-summary">
      <Chip kind={look[state]} size="md" label={t(`membership.fees.${label[state]}`, { year })} />
      {payable ? (
        <Button
          label={t('membership.online.payTotal', { total: formatCents(payable.totalCents) })}
          variant="accent"
          compact
          loading={busy}
          disabled={busy}
          onPress={pay}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.paper },
  summary: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  pending: { color: colors.danger, fontWeight: '600' },
  lines: { gap: space.xs },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md },
  label: { flex: 1, color: colors.sub },
  total: { fontWeight: '600', color: colors.ink },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
