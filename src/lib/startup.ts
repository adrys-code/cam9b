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

// The app scrolls inside its own ScrollViews; the document itself never should. Without this a drag
// that starts on the header or overscrolls a page makes iOS rubber-band (and Android Chrome pull to
// refresh) the whole document, so the sticky header slides down with it.
export function pinDocument(doc: { documentElement: { style: { setProperty: (k: string, v: string) => void } }; body: { style: { setProperty: (k: string, v: string) => void } } } | undefined): void {
  if (!doc) return;
  for (const el of [doc.documentElement, doc.body]) el.style.setProperty('overscroll-behavior', 'none');
}
