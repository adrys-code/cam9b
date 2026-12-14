// Native keeps the splash screen up until fonts load. Web must not: the page is
// pre-rendered with content, and rendering nothing on the client blanks it.
export function shouldHoldForFonts(os: string, fontsLoaded: boolean): boolean {
  return os !== 'web' && !fontsLoaded;
}

// Web hydrates the pre-rendered page in chunks; changing the i18n language while that
// is in progress makes the remaining text mismatch (#418). Wait until the browser is idle.
export function afterHydration(os: string, fn: () => void): void {
  if (os !== 'web') return fn();
  const idle = (globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (idle) idle(fn, { timeout: 1500 });
  else setTimeout(fn, 100);
}
