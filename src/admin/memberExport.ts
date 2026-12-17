// Admin → Membres → Exporta: the listed people as a CSV (opens in Excel, and imports again as it
// is: same columns and values the bulk import reads, see supabase/functions/_shared/userImport.ts)
// or as a printable A4 table (the browser's "Save as PDF", or a PDF to share on the phone).
import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';
import type { TFunction } from 'i18next';

import { supabase } from '@/lib/supabase';
import { choiceOf, priceOf, type Catalogue } from '@/membership/licences';
import { colors } from '@/theme/tokens';

export type ExportMember = {
  id: string;
  fullName: string;
  email: string;
  role: 'user' | 'member' | 'admin';
  phone: string | null;
  language: string;
  isFederated: boolean;
  licenceNumber: string | null;
  /** YYYY-MM-DD */
  licenceExpiresOn: string | null;
  /** ISO timestamp */
  createdAt: string;
  /** The club's form (member_details): null fields when they haven't filled it in. */
  firstName?: string | null;
  lastName?: string | null;
  idDocument?: string | null;
  /** YYYY-MM-DD */
  birthDate?: string | null;
  address?: string | null;
  whatsapp?: boolean | null;
  /** ISO timestamp */
  consentAt?: string | null;
  /** The licence chosen for the export's year (member_licences); null year = not chosen. */
  licenceYear?: number | null;
  licenceFederation?: string | null;
  licenceCode?: string | null;
};

type Lang = 'ca' | 'es';

/** Header names and values the import understands, in each language. */
const CSV_TEXT: Record<Lang, { header: string[]; roles: Record<ExportMember['role'], string>; yes: string; no: string }> = {
  ca: {
    // The import reads the first nine; the form's columns come after (names it does not take).
    header: ['Nom', 'Correu', 'Rol', 'Telèfon', 'Idioma', 'Federat', 'Llicència', 'Caducitat', 'Alta',
      'Nom (fitxa)', 'Cognoms', 'DNI/NIE/Passaport', 'Data de naixement', 'Adreça', 'Es federa', 'Tipus llicència',
      'Part federació', 'Quota CAM9B', 'Total', 'WhatsApp', 'Consentiment'],
    roles: { user: 'usuari', member: 'soci', admin: 'admin' },
    yes: 'sí',
    no: 'no',
  },
  es: {
    header: ['Nombre', 'Correo', 'Rol', 'Teléfono', 'Idioma', 'Federado', 'Licencia', 'Caducidad', 'Alta',
      'Nombre (ficha)', 'Apellidos', 'DNI/NIE/Pasaporte', 'Fecha de nacimiento', 'Dirección', 'Se federa', 'Tipo licencia',
      'Parte federación', 'Cuota CAM9B', 'Total', 'WhatsApp', 'Consentimiento'],
    roles: { user: 'usuario', member: 'socio', admin: 'admin' },
    yes: 'sí',
    no: 'no',
  },
};

/** "2027-12-31" (or an ISO timestamp) → "31/12/2027". */
function day(iso: string | null): string {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

/** One CSV field: a leading = + - @ would run as a formula in Excel, so it gets a quote mark. */
export function field(value: string, { formulaSafe = true } = {}): string {
  const safe = formulaSafe && /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[;"\r\n]/.test(safe) || safe !== value ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** 11090 → "110,90" (a number Excel reads in Catalan/Spanish locales). */
function euros(cents: number): string {
  return `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, '0')}`;
}

/**
 * The licence columns: se federa, tipus ("FEEC B"), federation part, club fee, total. Blank when
 * not chosen; no amounts without the licence year's prices (`catalogue`, from Tresoreria).
 */
function licenceCells(m: ExportMember, text: (typeof CSV_TEXT)[Lang], catalogue: Catalogue | null): string[] {
  if (m.licenceYear == null) return ['', '', '', '', ''];
  const choice = choiceOf(m.licenceFederation, m.licenceCode);
  const price = catalogue && catalogue.year === m.licenceYear ? priceOf(catalogue, choice) : null;
  return [
    choice ? text.yes : text.no,
    choice ? `${choice.federation.toUpperCase()} ${choice.code}` : '',
    price ? euros(price.federationCents) : '',
    price ? euros(price.clubCents) : '',
    price ? euros(price.totalCents) : '',
  ];
}

function cells(m: ExportMember, lang: Lang, catalogue: Catalogue | null): string[] {
  const text = CSV_TEXT[lang];
  return [
    m.fullName,
    m.email,
    text.roles[m.role],
    m.phone ?? '',
    m.language,
    m.isFederated ? text.yes : text.no,
    m.licenceNumber ?? '',
    day(m.licenceExpiresOn),
    day(m.createdAt),
    m.firstName ?? '',
    m.lastName ?? '',
    m.idDocument ?? '',
    day(m.birthDate ?? null),
    m.address ?? '',
    ...licenceCells(m, text, catalogue),
    m.whatsapp == null ? '' : m.whatsapp ? text.yes : text.no,
    day(m.consentAt ?? null),
  ];
}

/** `catalogue`: the prices of the export's licence year (getCatalogue), for the amounts. */
export function membersCsv(rows: ExportMember[], lang: Lang, catalogue: Catalogue | null = null): string {
  const header = CSV_TEXT[lang].header.join(';');
  // Phones are checked by the database (+, digits, spaces): a leading + stays as is to import again.
  const body = rows.map((m) => cells(m, lang, catalogue).map((v, i) => field(v, { formulaSafe: i !== 3 })).join(';'));
  // BOM so Excel reads UTF-8 (accents); CRLF line ends.
  return `﻿${[header, ...body].join('\r\n')}\r\n`;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export function membersReportHtml({
  rows,
  t,
  lang,
  title,
  generatedOn,
  fontFaceCss,
  toolbar = true,
  catalogue = null,
}: {
  rows: ExportMember[];
  t: TFunction;
  lang: string;
  /** The list: "Socis", "Usuaris"… */
  title: string;
  /** 'YYYY-MM-DD' */
  generatedOn: string;
  fontFaceCss: string;
  /** The "Save as PDF / Print" bar on screen (web). Off for the PDF the phone makes. */
  toolbar?: boolean;
  /** The prices of the export's licence year (getCatalogue), for the amounts. */
  catalogue?: Catalogue | null;
}): string {
  const l: Lang = lang === 'es' ? 'es' : 'ca';
  const text = CSV_TEXT[l];
  const head = text.header.map((h) => `<th>${esc(h)}</th>`).join('');
  const body = rows.map((m) => `<tr>${cells(m, l, catalogue).map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('');
  return `<!DOCTYPE html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(`${t('common.appName')} · ${title}`)}</title>
<style>
${fontFaceCss}
:root { --ink: ${colors.ink}; --paper: ${colors.paper}; --muted: ${colors.muted}; --hairline: ${colors.hairline}; --accent: ${colors.mustardText}; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--paper); color: var(--ink); font-family: 'Archivo-Regular', Arial, sans-serif; font-size: 8px; line-height: 1.3; }
main { max-width: 1600px; margin: 0 auto; padding: 32px 24px 48px; }
.mono { font-family: 'IBMPlexMono-Regular', 'Courier New', monospace; text-transform: uppercase; letter-spacing: 0.12em; font-size: 10px; color: var(--muted); }
header { border-bottom: 1px solid var(--ink); padding-bottom: 12px; margin-bottom: 16px; }
h1 { font-family: 'ArchivoDisplay', 'Arial Narrow', sans-serif; text-transform: uppercase; font-size: 32px; line-height: 1; margin: 6px 0 4px; }
h1 em { font-family: 'InstrumentSerif-Italic', Georgia, serif; text-transform: none; font-weight: normal; color: var(--accent); }
table { width: 100%; border-collapse: collapse; }
th { text-align: left; border-bottom: 1px solid var(--ink); padding: 4px 3px; font-family: 'IBMPlexMono-Regular', 'Courier New', monospace; text-transform: uppercase; letter-spacing: 0.04em; font-size: 7px; }
td { border-bottom: 1px solid var(--hairline); padding: 3px; vertical-align: top; word-break: break-word; }
.toolbar { display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 16px; }
.toolbar button { font: inherit; font-family: 'IBMPlexMono-Medium', 'Courier New', monospace; text-transform: uppercase; letter-spacing: 0.1em; font-size: 12px; min-height: 44px; padding: 0 16px; border-radius: 8px; border: 1px solid var(--ink); background: var(--ink); color: var(--paper); cursor: pointer; }
@page { size: A4 landscape; margin: 12mm 10mm; }
@media print {
  body { background: #fff; }
  main { max-width: none; padding: 0; }
  .toolbar { display: none; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; }
}
</style>
</head>
<body>
<main>
${toolbar ? `<div class="toolbar"><button type="button" id="print">${esc(t('treasury.report.print'))}</button></div>` : ''}
<header>
<div class="mono">${esc(t('common.clubName'))}</div>
<h1>${esc(t('common.appName'))} <em>${esc(title)}</em></h1>
<div class="mono">${esc(t('admin.export.generated', { date: day(generatedOn), count: rows.length }))}</div>
</header>
<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
</main>
</body>
</html>`;
}

/** 'Socis', '2026-12-16', 'csv' → 'cam-9b-socis-2026-12-16.csv'. */
export function exportFileName(title: string, date: string, ext: 'csv' | 'pdf'): string {
  const slug = `CAM 9B ${title} ${date}`
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug}.${ext}`;
}

/** Everyone's data for the export, with the licence chosen for `year` (getFormYear; admins only: the RPC refuses anyone else). */
export async function listMembersForExport(year: number): Promise<ExportMember[]> {
  const { data, error } = await supabase.rpc('admin_member_export', { p_year: year });
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.id,
    fullName: r.full_name ?? '',
    email: r.email,
    role: r.role,
    phone: r.phone,
    language: r.language,
    isFederated: r.is_federated,
    licenceNumber: r.licence_number,
    licenceExpiresOn: r.licence_expires_on,
    createdAt: r.created_at,
    firstName: r.first_name,
    lastName: r.last_name,
    idDocument: r.id_document,
    birthDate: r.birth_date,
    address: r.address,
    whatsapp: r.whatsapp,
    consentAt: r.consent_at,
    licenceYear: r.licence_year,
    licenceFederation: r.licence_federation,
    licenceCode: r.licence_code,
  }));
}

/** Web: downloads the CSV. Phone: writes it and opens the share sheet. */
export async function saveCsv(csv: string, fileName: string, os: string): Promise<void> {
  if (os === 'web') {
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return;
  }
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  file.write(csv);
  await shareAsync(file.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text', dialogTitle: fileName });
}
