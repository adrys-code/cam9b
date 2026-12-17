import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';

import { supabase } from '@/lib/supabase';

import type { FeeQuote } from '../../supabase/functions/_shared/stripeFees';

export type { FeeLine, FeeQuote } from '../../supabase/functions/_shared/stripeFees';

/**
 * Online fee payment (Stripe Checkout, Edge Function fee-checkout). The server decides everything:
 * whether it is on (Stripe secrets set), the year and the amount. null = online payment is off or
 * unreachable: the profile then simply shows no pay button.
 */
export async function getOnlinePayment(): Promise<FeeQuote | null> {
  try {
    const { data, error } = await supabase.functions.invoke('fee-checkout', { body: { action: 'status' } });
    if (error || !data?.enabled || !data.quote) return null;
    return data.quote as FeeQuote;
  } catch {
    return null;
  }
}

/** Creates the Checkout Session and returns its URL (throws when there is nothing to pay or it fails). */
export async function createCheckout(): Promise<string> {
  const { data, error } = await supabase.functions.invoke('fee-checkout', { body: { action: 'checkout' } });
  if (error || typeof data?.url !== 'string') throw new Error('checkout failed');
  return data.url;
}

/**
 * Opens Stripe's page: in the same tab on the web (Stripe sends the member back to the profile),
 * in the in-app browser on Android (the fee is reloaded when it closes).
 */
export async function openCheckout(url: string): Promise<void> {
  if (Platform.OS === 'web') {
    window.location.assign(url);
    return;
  }
  await WebBrowser.openBrowserAsync(url);
}
