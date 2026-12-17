// The shop never names the payment provider or the method's technical name to buyers: the
// button is «Pagar · <total>» (as the fee's, see FeeCard's test). The emails have their own check.
it('never names the payment provider in the shop texts', () => {
  const ca = require('@/i18n/ca.json');
  const es = require('@/i18n/es.json');
  const shopFacing = JSON.stringify([ca.shop, es.shop, ca.nav, es.nav]);
  expect(shopFacing).not.toMatch(/stripe/i);
  expect(shopFacing).not.toMatch(/\bSEPA\b/i); // ("separats" is fine)
  expect(ca.shop.cart.pay).toBe('Pagar · {{total}}');
  expect(es.shop.cart.pay).toBe('Pagar · {{total}}');
});
