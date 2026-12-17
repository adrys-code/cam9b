import { supabase } from '@/lib/supabase';

import { createCheckout, getOnlinePayment } from '../onlinePayment';

jest.mock('@/lib/supabase', () => ({ supabase: { functions: { invoke: jest.fn() } } }));
const invoke = supabase.functions.invoke as jest.Mock;

beforeEach(() => jest.clearAllMocks());

describe('getOnlinePayment', () => {
  it('returns the server quote when Stripe is configured', async () => {
    invoke.mockResolvedValue({ data: { enabled: true, quote: { status: 'paid', year: 2027 } }, error: null });
    await expect(getOnlinePayment()).resolves.toEqual({ status: 'paid', year: 2027 });
    expect(invoke).toHaveBeenCalledWith('fee-checkout', { body: { action: 'status' } });
  });

  it('is off (null) when the function says 503, fails, or is not deployed', async () => {
    invoke.mockResolvedValue({ data: null, error: { message: 'Edge Function returned a non-2xx status code' } });
    await expect(getOnlinePayment()).resolves.toBeNull();
    invoke.mockResolvedValue({ data: { enabled: false }, error: null });
    await expect(getOnlinePayment()).resolves.toBeNull();
    invoke.mockRejectedValue(new Error('network'));
    await expect(getOnlinePayment()).resolves.toBeNull();
  });
});

describe('createCheckout', () => {
  it('asks the server for a session and never sends an amount', async () => {
    invoke.mockResolvedValue({ data: { url: 'https://checkout.stripe.com/c/pay/cs_test' }, error: null });
    await expect(createCheckout()).resolves.toBe('https://checkout.stripe.com/c/pay/cs_test');
    expect(invoke).toHaveBeenCalledWith('fee-checkout', { body: { action: 'checkout' } });
  });

  it('throws when there is nothing to pay or it fails', async () => {
    invoke.mockResolvedValue({ data: null, error: { message: '409' } });
    await expect(createCheckout()).rejects.toThrow();
  });
});
