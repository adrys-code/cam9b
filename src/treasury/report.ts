import { File, Paths } from 'expo-file-system';
import { printToFileAsync } from 'expo-print';
import { shareAsync } from 'expo-sharing';
import type { TFunction } from 'i18next';

import { colors } from '@/theme/tokens';

import { entryConcept, formatDay, monthName } from './labels';
import { entryShownDate, type YearSummary } from './ledger';
import { formatCents, signedCents } from './money';

/**
 * The yearly treasury report as a standalone HTML document with a print stylesheet (A4). The page
 * opens it in a new tab and the browser's "Save as PDF" makes the PDF: no server, no library.
 * Colours come from the design tokens; the site's self-hosted fonts are passed in as
 * `fontFaceCss` (the @font-face rules of the open page), with generic fallbacks.
 */

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export function reportTitle(t: TFunction, year: number): string {
  return `${t('common.appName')} · ${t('treasury.report.title', { year })}`;
}

export function reportHtml({
  summary,
  t,
  lang,
  generatedOn,
  fontFaceCss,
  toolbar = true,
}: {
  summary: YearSummary;
  t: TFunction;
  lang: string;
  /** 'YYYY-MM-DD' */
  generatedOn: string;
  fontFaceCss: string;
  /** The "Save as PDF / Print" bar on screen (web). Off for the PDF the phone makes. */
  toolbar?: boolean;
}): string {
  const money = (c: number) => esc(formatCents(c));
  const stats = [
    [t('treasury.stats.opening'), summary.openingCents],
    [t('treasury.stats.income'), summary.incomeCents],
    [t('treasury.stats.expenses'), summary.expenseCents],
    [t('treasury.stats.closing'), summary.closingCents],
  ] as const;

  const categoryRows = summary.byCategory
    .map(
      (c) =>
        `<tr><td>${esc(t(`treasury.categories.${c.category}`))}</td><td class="num">${c.incomeCents ? money(c.incomeCents) : ''}</td>` +
        `<td class="num">${c.expenseCents ? money(c.expenseCents) : ''}</td><td class="num">${money(c.incomeCents - c.expenseCents)}</td></tr>`,
    )
    .join('');

  const monthRows = summary.months
    .map(
      (m) =>
        `<tr><td>${esc(monthName(m.month, lang))}</td><td class="num">${m.incomeCents ? money(m.incomeCents) : ''}</td>` +
        `<td class="num">${m.expenseCents ? money(m.expenseCents) : ''}</td><td class="num">${money(m.balanceCents)}</td></tr>`,
    )
    .join('');

  let running = summary.openingCents;
  const movementRows = summary.entries
    .map((e) => {
      running += signedCents(e);
      const extra = e.source === 'manual' ? [e.movement.eventTitle ? t('treasury.movements.event', { title: e.movement.eventTitle }) : '', e.movement.notes].filter(Boolean) : [];
      return (
        `<tr><td class="date">${formatDay(entryShownDate(e))}</td><td>${esc(entryConcept(e, t))}` +
        `${extra.map((x) => `<div class="sub">${esc(x)}</div>`).join('')}</td>` +
        `<td>${esc(t(`treasury.categories.${e.category}`))}</td>` +
        `<td class="num">${e.kind === 'income' ? money(e.amountCents) : ''}</td>` +
        `<td class="num">${e.kind === 'expense' ? money(e.amountCents) : ''}</td>` +
        `<td class="num">${money(running)}</td></tr>`
      );
    })
    .join('');

  const col = (k: string) => esc(t(`treasury.report.columns.${k}`));
  const title = reportTitle(t, summary.year);

  return `<!DOCTYPE html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
${fontFaceCss}
:root { --ink: ${colors.ink}; --paper: ${colors.paper}; --muted: ${colors.muted}; --hairline: ${colors.hairline}; --accent: ${colors.mustardText}; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--paper); color: var(--ink); font-family: 'Archivo-Regular', Arial, sans-serif; font-size: 12px; line-height: 1.45; }
main { max-width: 900px; margin: 0 auto; padding: 32px 24px 48px; }
.mono { font-family: 'IBMPlexMono-Regular', 'Courier New', monospace; text-transform: uppercase; letter-spacing: 0.12em; font-size: 10px; color: var(--muted); }
header { border-bottom: 1px solid var(--ink); padding-bottom: 12px; margin-bottom: 20px; }
h1 { font-family: 'ArchivoDisplay', 'Arial Narrow', sans-serif; text-transform: uppercase; font-size: 36px; line-height: 1; margin: 6px 0 4px; }
h1 em { font-family: 'InstrumentSerif-Italic', Georgia, serif; text-transform: none; font-weight: normal; color: var(--accent); }
h2 { font-family: 'ArchivoCondensed-ExtraBold', 'Arial Narrow', sans-serif; text-transform: uppercase; font-size: 16px; margin: 24px 0 8px; }
.stats { display: flex; flex-wrap: wrap; border-top: 1px solid var(--ink); border-bottom: 1px solid var(--ink); }
.stat { flex: 1 1 150px; padding: 8px 12px; border-left: 1px solid var(--ink); }
.stat:first-child { border-left: 0; }
.stat b { display: block; font-family: 'ArchivoDisplay', 'Arial Narrow', sans-serif; font-size: 20px; font-weight: 800; }
table { width: 100%; border-collapse: collapse; }
th { text-align: left; border-bottom: 1px solid var(--ink); padding: 6px 6px; }
td { border-bottom: 1px solid var(--hairline); padding: 5px 6px; vertical-align: top; }
td.num, th.num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
td.date { white-space: nowrap; }
.sub { color: var(--muted); font-size: 10.5px; }
tfoot td { border-top: 1px solid var(--ink); border-bottom: 0; font-weight: bold; }
.toolbar { display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 16px; }
.toolbar button { font: inherit; font-family: 'IBMPlexMono-Medium', 'Courier New', monospace; text-transform: uppercase; letter-spacing: 0.1em; font-size: 12px; min-height: 44px; padding: 0 16px; border-radius: 8px; border: 1px solid var(--ink); background: var(--ink); color: var(--paper); cursor: pointer; }
@page { size: A4; margin: 14mm 12mm; }
@media print {
  body { background: #fff; }
  main { max-width: none; padding: 0; }
  .toolbar { display: none; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; }
  h2 { break-after: avoid; }
  /* Every section after the summary starts on its own page. */
  section + section { break-before: page; }
}
</style>
</head>
<body>
<main>
${toolbar ? `<div class="toolbar"><button type="button" id="print">${esc(t('treasury.report.print'))}</button></div>` : ''}
<header>
<div class="mono">${esc(t('common.clubName'))}</div>
<h1>${esc(t('common.appName'))} <em>${esc(t('treasury.report.title', { year: summary.year }))}</em></h1>
<div class="mono">${esc(t('treasury.report.generated', { date: formatDay(generatedOn) }))}</div>
</header>
<section>
<h2>${esc(t('treasury.report.summary'))}</h2>
<div class="stats">${stats.map(([label, v]) => `<div class="stat"><span class="mono">${esc(label)}</span><b>${money(v)}</b></div>`).join('')}</div>
</section>
<section>
<h2>${esc(t('treasury.byCategory.title'))}</h2>
<table><thead><tr><th>${col('category')}</th><th class="num">${col('income')}</th><th class="num">${col('expense')}</th><th class="num">${esc(t('treasury.byCategory.net'))}</th></tr></thead>
<tbody>${categoryRows || `<tr><td colspan="4">${esc(t('treasury.report.none'))}</td></tr>`}</tbody>
<tfoot><tr><td>${esc(t('treasury.report.total'))}</td><td class="num">${money(summary.incomeCents)}</td><td class="num">${money(summary.expenseCents)}</td><td class="num">${money(summary.incomeCents - summary.expenseCents)}</td></tr></tfoot></table>
</section>
<section>
<h2>${esc(t('treasury.monthly.title'))}</h2>
<table><thead><tr><th>${esc(t('treasury.monthly.month'))}</th><th class="num">${col('income')}</th><th class="num">${col('expense')}</th><th class="num">${esc(t('treasury.monthly.balance'))}</th></tr></thead>
<tbody>${monthRows}</tbody></table>
</section>
<section>
<h2>${esc(t('treasury.report.movements'))}</h2>
<table><thead><tr><th>${col('date')}</th><th>${col('concept')}</th><th>${col('category')}</th><th class="num">${col('income')}</th><th class="num">${col('expense')}</th><th class="num">${col('balance')}</th></tr></thead>
<tbody><tr><td></td><td>${esc(t('treasury.stats.opening'))}</td><td></td><td></td><td></td><td class="num">${money(summary.openingCents)}</td></tr>${movementRows}</tbody>
<tfoot><tr><td></td><td>${esc(t('treasury.stats.closing'))}</td><td></td><td class="num">${money(summary.incomeCents)}</td><td class="num">${money(summary.expenseCents)}</td><td class="num">${money(summary.closingCents)}</td></tr></tfoot></table>
</section>
</main>
</body>
</html>`;
}

/** The @font-face rules of the open page, so the report uses the site's self-hosted fonts. */
export function pageFontFaces(doc: Document): string {
  const rules: string[] = [];
  for (const sheet of Array.from(doc.styleSheets)) {
    let list: CSSRuleList;
    try {
      list = sheet.cssRules;
    } catch {
      continue; // cross-origin sheet
    }
    for (const rule of Array.from(list)) if (rule.cssText.startsWith('@font-face')) rules.push(rule.cssText);
  }
  return rules.join('\n');
}

/**
 * Opens the report in a new tab and starts the print dialog ("Save as PDF"). Must run inside the
 * click handler, or the browser blocks the tab. Returns false when it was blocked anyway.
 */
export function openReport(html: string, opened?: Window | null): boolean {
  // `opened`: a tab opened earlier in the click, when the report needs data loaded first.
  const w = opened === undefined ? window.open('', '_blank') : opened;
  if (!w) return false;
  w.document.open();
  w.document.write(html);
  w.document.close();
  const print = () => {
    w.focus();
    w.print();
  };
  w.document.getElementById('print')?.addEventListener('click', print);
  // Print once the fonts are in, so the PDF does not fall back to the generic families.
  const ready = (w.document as Document & { fonts?: { ready: Promise<unknown> } }).fonts?.ready ?? Promise.resolve();
  ready.then(print, print);
  return true;
}

/** File name for the report: 'CAM 9B · Tresoreria 2026' → 'cam-9b-tresoreria-2026.pdf'. */
export function reportFileName(title: string): string {
  const slug = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'report'}.pdf`;
}

/**
 * Phone: renders the report (built with `toolbar: false`) to an A4 PDF and opens the share sheet,
 * to save it (Drive, Files) or send it. Rejects when the PDF cannot be made.
 */
export async function shareReportPdf(html: string, title: string, { landscape = false, fileName }: { landscape?: boolean; fileName?: string } = {}): Promise<void> {
  // A4 at 72 PPI (the default is US Letter).
  const { uri } = await printToFileAsync({ html, width: landscape ? 842 : 595, height: landscape ? 595 : 842 });
  // A readable name instead of the print cache's random one.
  const pdf = new File(uri);
  await pdf.move(new File(Paths.cache, fileName ?? reportFileName(title)), { overwrite: true });
  await shareAsync(pdf.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: title });
}

