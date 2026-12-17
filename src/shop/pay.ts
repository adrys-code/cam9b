import { router } from 'expo-router';
import { Platform } from 'react-native';

import { openCheckout } from '@/membership/onlinePayment';

import { startShopCheckout } from './api';

/**
 * «Pagar»: asks shop-checkout for the payment page and opens it. The web goes there in the same
 * tab (the payment page sends the buyer back to /botiga/comanda/<id>); the app opens the in-app
 * browser and, when it closes, shows the order page (which waits for the confirmation).
 */
export async function payCart(): Promise<void> {
  const { url, orderId } = await startShopCheckout();
  await openCheckout(url);
  if (Platform.OS !== 'web') router.push(`/botiga/comanda/${orderId}?pagament=ok` as never);
}
