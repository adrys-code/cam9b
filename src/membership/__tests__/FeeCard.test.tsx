import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { initI18n } from '@/i18n';

import { FeeCard, FeeCardView, FeeSummary, useFee } from '../FeeCard';
import { getMyFee, getOpenFeeYear } from '../fees';
import { createCheckout, getOnlinePayment, openCheckout, type FeeQuote } from '../onlinePayment';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('../fees', () => ({ ...jest.requireActual('../fees'), getMyFee: jest.fn(), getOpenFeeYear: jest.fn() }));
jest.mock('../onlinePayment', () => ({ getOnlinePayment: jest.fn(), createCheckout: jest.fn(), openCheckout: jest.fn() }));

const payable: FeeQuote = {
  status: 'payable',
  year: 2027,
  lines: [
    { key: 'club', label: 'Quota CAM 9B 2027', cents: 3000 },
    { key: 'licence', label: 'Llicència FEEC B 2027', cents: 8090 },
    { key: 'handling', label: 'Despeses de gestió', cents: 150 },
  ],
  totalCents: 11240,
  breakdown: { clubCents: 3000, licenceCents: 8090, handlingCents: 150, federation: 'feec', code: 'B' },
};

const fee = (paidOn: string | null) => (getMyFee as jest.Mock).mockResolvedValue({ year: 2027, paidOn, amountCents: null });
const online = (q: FeeQuote | null) => (getOnlinePayment as jest.Mock).mockResolvedValue(q);
const payButton = () => screen.queryByText('Pagar online');

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  // Tresoreria has opened 2027 (membership_fee_years): that is the year members see and pay.
  (getOpenFeeYear as jest.Mock).mockResolvedValue(2027);
});

it('unpaid and Stripe configured: lists the lines and offers to pay online', async () => {
  fee(null);
  online(payable);
  await render(<FeeCard userId="u1" />);
  await waitFor(() => expect(screen.getByText('Quota 2027')).toBeTruthy());
  expect(screen.getByText('Pendent de pagament')).toBeTruthy();
  expect(screen.getByText('Despeses de gestió')).toBeTruthy();
  expect(screen.getByText('1,50 €')).toBeTruthy();
  expect(screen.getByText('112,40 €')).toBeTruthy();
  expect(getMyFee).toHaveBeenCalledWith('u1', 2027);
  (createCheckout as jest.Mock).mockResolvedValue('https://checkout.stripe.com/c/pay/cs_test');
  await fireEvent.press(payButton()!);
  await waitFor(() => expect(openCheckout).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_test'));
});

it('unpaid and Stripe not configured: shows the state, no pay button', async () => {
  fee(null);
  online(null);
  await render(<FeeCard userId="u1" />);
  await waitFor(() => expect(screen.getByText('Pendent de pagament')).toBeTruthy());
  expect(payButton()).toBeNull();
  expect(screen.queryByText('Total')).toBeNull();
});

it('paid: shows the date and no pay button, configured or not', async () => {
  fee('2027-01-04');
  online({ status: 'paid', year: 2027 });
  await render(<FeeCard userId="u1" />);
  await waitFor(() => expect(screen.getByText('Pagada el 04/01/2027')).toBeTruthy());
  expect(payButton()).toBeNull();
  expect(screen.queryByText('Pendent de pagament')).toBeNull();
});

it('paid, Stripe not configured', async () => {
  fee('2027-01-04');
  online(null);
  await render(<FeeCard userId="u1" />);
  await waitFor(() => expect(screen.getByText('Pagada el 04/01/2027')).toBeTruthy());
  expect(payButton()).toBeNull();
});

it('asks to choose the licence (above, in Quota) when the year has none yet', async () => {
  fee(null);
  online({ status: 'no_form', year: 2027 });
  await render(<FeeCard userId="u1" />);
  await waitFor(() => expect(screen.getByText(/Tria a dalt si et vols federar el 2027/)).toBeTruthy());
  expect(payButton()).toBeNull();
});

it('says when opening the payment fails', async () => {
  fee(null);
  online(payable);
  (createCheckout as jest.Mock).mockRejectedValue(new Error('x'));
  await render(<FeeCard userId="u1" />);
  await waitFor(() => expect(payButton()).toBeTruthy());
  await fireEvent.press(payButton()!);
  await waitFor(() => expect(screen.getByText("No s'ha pogut obrir el pagament. Torna-ho a provar.")).toBeTruthy());
  expect(openCheckout).not.toHaveBeenCalled();
});

it('back from Stripe: processing until the webhook ticks it, then thanks', async () => {
  jest.useFakeTimers();
  try {
    fee(null);
    online(payable);
    await render(<FeeCard userId="u1" paymentResult="ok" />);
    await waitFor(() => expect(screen.getByText(/Estem confirmant el pagament/)).toBeTruthy());
    expect(payButton()).toBeNull();
    fee('2027-01-04');
    online({ status: 'paid', year: 2027 });
    await jest.advanceTimersByTimeAsync(4000);
    await waitFor(() => expect(screen.getByText('Pagament rebut. Gràcies!')).toBeTruthy());
    expect(screen.getByText('Pagada el 04/01/2027')).toBeTruthy();
  } finally {
    jest.useRealTimers();
  }
});

it('back from a cancelled payment', async () => {
  fee(null);
  online(payable);
  await render(<FeeCard userId="u1" paymentResult="cancel" />);
  await waitFor(() => expect(screen.getByText("Has cancel·lat el pagament. No s'ha cobrat res.")).toBeTruthy());
  expect(payButton()).toBeTruthy();
});

it('a SEPA payment in flight: «Pagament en tràmit (domiciliació bancària)» and no pay button', async () => {
  fee(null);
  online({ status: 'processing', year: 2027 });
  await render(<FeeCard userId="u1" />);
  await waitFor(() => expect(screen.getByText('Pagament en tràmit (domiciliació bancària)')).toBeTruthy());
  expect(payButton()).toBeNull();
  expect(screen.queryByText('Pendent de pagament')).toBeNull();
});

it('never names the payment provider to the member', () => {
  const ca = require('@/i18n/ca.json');
  const es = require('@/i18n/es.json');
  const memberFacing = JSON.stringify([ca.membership ?? {}, es.membership ?? {}, ca.profile ?? {}, es.profile ?? {}]);
  expect(memberFacing).not.toMatch(/Stripe/);
});

it('shows the fee state straight away, without waiting for the online-payment check', async () => {
  fee(null);
  (getOnlinePayment as jest.Mock).mockReturnValue(new Promise(() => undefined));
  await render(<FeeCard userId="u1" />);
  await waitFor(() => expect(screen.getByText('Quota 2027')).toBeTruthy());
  expect(screen.getByText('Pendent de pagament')).toBeTruthy();
  expect(payButton()).toBeNull();
});

describe('the year comes from Tresoreria (the newest year opened there)', () => {
  it('shows and loads the open year: «Quota 2028» once 2028 is opened', async () => {
    (getOpenFeeYear as jest.Mock).mockResolvedValue(2028);
    (getMyFee as jest.Mock).mockResolvedValue({ year: 2028, paidOn: null, amountCents: 3500 });
    online({ ...payable, year: 2028 });
    await render(<FeeCard userId="u1" />);
    await waitFor(() => expect(screen.getByText('Quota 2028')).toBeTruthy());
    expect(getMyFee).toHaveBeenCalledWith('u1', 2028);
    expect(payButton()).toBeTruthy();
  });

  it('no pay button when the server quotes another year than the open one', async () => {
    (getOpenFeeYear as jest.Mock).mockResolvedValue(2028);
    (getMyFee as jest.Mock).mockResolvedValue({ year: 2028, paidOn: null, amountCents: 3500 });
    online(payable); // 2027
    await render(<FeeCard userId="u1" />);
    await waitFor(() => expect(screen.getByText('Quota 2028')).toBeTruthy());
    expect(screen.getByText('Pendent de pagament')).toBeTruthy();
    expect(payButton()).toBeNull();
  });

  it('a year without licence prices (e.g. 2026): the state, no pay button', async () => {
    (getOpenFeeYear as jest.Mock).mockResolvedValue(2026);
    (getMyFee as jest.Mock).mockResolvedValue({ year: 2026, paidOn: null, amountCents: 4000 });
    online({ status: 'no_catalogue', year: 2026 });
    await render(<FeeCard userId="u1" />);
    await waitFor(() => expect(screen.getByText('Quota 2026')).toBeTruthy());
    expect(screen.getByText('Pendent de pagament')).toBeTruthy();
    expect(payButton()).toBeNull();
  });

  it('no year opened in Tresoreria: no fee card at all (nothing to pay)', async () => {
    (getOpenFeeYear as jest.Mock).mockResolvedValue(null);
    online({ status: 'not_open', year: null });
    await render(<FeeCard userId="u1" />);
    await waitFor(() => expect(getOpenFeeYear).toHaveBeenCalled());
    expect(getMyFee).not.toHaveBeenCalled();
    expect(screen.queryByText(/Quota/)).toBeNull();
    expect(payButton()).toBeNull();
  });
});

describe('FeeSummary (top of the profile) shares one state with FeeCardView', () => {
  function Both({ paymentResult }: { paymentResult?: 'ok' | 'cancel' }) {
    const fee = useFee({ userId: 'u1', paymentResult });
    return (
      <>
        <FeeSummary fee={fee} />
        <FeeCardView fee={fee} />
      </>
    );
  }

  it('pending: «Quota 2027 pendent» and «Pagar <total>», which opens the same checkout; one load', async () => {
    fee(null);
    online(payable);
    await render(<Both />);
    await waitFor(() => expect(screen.getByText('Quota 2027 pendent')).toBeTruthy());
    await waitFor(() => expect(screen.getByText('Pagar 112,40 €')).toBeTruthy());
    expect(getOnlinePayment).toHaveBeenCalledTimes(1);
    expect(getMyFee).toHaveBeenCalledTimes(1);
    (createCheckout as jest.Mock).mockResolvedValue('https://checkout.stripe.com/c/pay/cs_test');
    await fireEvent.press(screen.getByText('Pagar 112,40 €'));
    await waitFor(() => expect(openCheckout).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_test'));
  });

  it('paid: «Quota 2027 pagada», no pay button', async () => {
    fee('2027-01-04');
    online({ status: 'paid', year: 2027 });
    await render(<Both />);
    await waitFor(() => expect(screen.getByText('Quota 2027 pagada')).toBeTruthy());
    expect(screen.queryByText(/^Pagar /)).toBeNull();
  });

  it('a SEPA payment in flight: «en tràmit», no pay button', async () => {
    fee(null);
    online({ status: 'processing', year: 2027 });
    await render(<Both />);
    await waitFor(() => expect(screen.getByText('Quota 2027 en tràmit')).toBeTruthy());
    expect(screen.queryByText(/^Pagar /)).toBeNull();
  });

  it('online payment off: just the pending chip', async () => {
    fee(null);
    online(null);
    await render(<Both />);
    await waitFor(() => expect(screen.getByText('Quota 2027 pendent')).toBeTruthy());
    expect(screen.queryByText(/^Pagar /)).toBeNull();
  });

  it('back from the payment page: no «Pagar» at the top while it is confirmed', async () => {
    fee(null);
    online(payable);
    await render(<Both paymentResult="ok" />);
    await waitFor(() => expect(screen.getByText(/Estem confirmant el pagament/)).toBeTruthy());
    expect(screen.queryByText(/^Pagar /)).toBeNull();
  });
});
