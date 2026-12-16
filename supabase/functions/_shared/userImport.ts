// Pure module (no Deno/Node APIs): the admin's bulk sign-up CSV, read the same way by the app
// (preview) and by the admin-import-users Edge Function (which never trusts the preview).

export type ImportRole = 'user' | 'member' | 'admin';
export type ImportRow = {
  line: number;
  email: string;
  fullName: string;
  role: ImportRole;
  phone: string | null;
  language: 'ca' | 'es';
  isFederated: boolean;
  licenceNumber: string | null;
  /** YYYY-MM-DD */
  licenceExpiresOn: string | null;
};
export type ImportProblem = 'email' | 'name' | 'role' | 'phone' | 'language' | 'federated' | 'licenceDate' | 'duplicate';
export type ParsedLine = { line: number; email: string; fullName: string; row?: ImportRow; problem?: ImportProblem };
export type HeaderError = 'empty' | 'columns' | 'tooMany';

/** One sign-up batch: the club's first members fit with room to spare. */
export const MAX_IMPORT_ROWS = 200;

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase();

const COLUMNS: Record<'email' | 'name' | 'role' | 'phone' | 'language' | 'federated' | 'licence' | 'expires', string[]> = {
  email: ['email', 'e-mail', 'correu', 'correo', 'mail'],
  name: ['nom', 'nombre', 'name', 'full_name', 'nom complet', 'nombre completo'],
  role: ['rol', 'role'],
  phone: ['telefon', 'telefono', 'phone', 'mobil', 'movil'],
  language: ['idioma', 'language', 'lang'],
  federated: ['federat', 'federada', 'federat/da', 'federado', 'federated'],
  licence: ['llicencia', 'licencia', 'licence', 'license', 'num llicencia', 'numero llicencia', 'numero licencia'],
  expires: ['caducitat', 'caducidad', 'caducitat llicencia', 'caducidad licencia', 'expires', 'licence_expires_on'],
};

const YES = ['si', 'sí', 's', 'yes', 'y', 'x', '1', 'true'];
const NO = ['no', 'n', '0', 'false'];

/** "31/12/2026" or "2026-12-31" → "2026-12-31"; null when it is not a real date. */
function isoDate(text: string): string | null {
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const parts = dmy ? [dmy[3], dmy[2], dmy[1]] : ymd ? [ymd[1], ymd[2], ymd[3]] : null;
  if (!parts) return null;
  const [y, m, d] = parts;
  const iso = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : null;
}

const ROLES: Record<string, ImportRole> = {
  usuari: 'user',
  usuario: 'user',
  user: 'user',
  soci: 'member',
  socia: 'member',
  socio: 'member',
  member: 'member',
  admin: 'admin',
  administrador: 'admin',
  administradora: 'admin',
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Same rule as the database (admin_update_profile, membership requests).
const PHONE = /^\+?[0-9 ]{9,15}$/;

/** Splits one CSV line on `sep`, honouring "quoted, fields" and "" escapes. */
function splitLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out.map((f) => f.trim());
}

/**
 * The CSV as lines to sign up: header names in Catalan, Spanish or English (any order; email, nom
 * and rol required; telefon, idioma, federat, llicència and caducitat optional), comma or semicolon separated. Each data line comes
 * back with its row, or with the first problem found; a repeated email is a problem on its later lines.
 */
export function parseUserCsv(text: string): { lines: ParsedLine[]; headerError?: HeaderError } {
  const all = text.replace(/^﻿/, '').split(/\r?\n/);
  const header = all[0] ?? '';
  if (!header.trim()) return { lines: [], headerError: 'empty' };
  const sep = (header.match(/;/g)?.length ?? 0) > (header.match(/,/g)?.length ?? 0) ? ';' : ',';
  const names = splitLine(header, sep).map(fold);
  const at = (key: keyof typeof COLUMNS) => names.findIndex((n) => COLUMNS[key].includes(n));
  const col = { email: at('email'), name: at('name'), role: at('role'), phone: at('phone'), language: at('language'), federated: at('federated'), licence: at('licence'), expires: at('expires') };
  if (col.email < 0 || col.name < 0 || col.role < 0) return { lines: [], headerError: 'columns' };

  const data = all.map((l, i) => ({ text: l, line: i + 1 })).slice(1).filter((l) => l.text.trim() !== '');
  if (data.length > MAX_IMPORT_ROWS) return { lines: [], headerError: 'tooMany' };

  const seen = new Set<string>();
  const lines = data.map(({ text: l, line }): ParsedLine => {
    const f = splitLine(l, sep);
    const get = (i: number) => (i >= 0 ? (f[i] ?? '').trim() : '');
    const email = get(col.email).toLowerCase();
    const fullName = get(col.name).replace(/\s+/g, ' ');
    const role = ROLES[fold(get(col.role))];
    const phone = get(col.phone) || null;
    const langText = fold(get(col.language));
    const fedText = fold(get(col.federated));
    const expiresText = get(col.expires);
    const licenceExpiresOn = expiresText ? isoDate(expiresText) : null;
    const base = { line, email, fullName };
    if (!EMAIL.test(email)) return { ...base, problem: 'email' };
    if (!fullName) return { ...base, problem: 'name' };
    if (!role) return { ...base, problem: 'role' };
    if (phone && !PHONE.test(phone)) return { ...base, problem: 'phone' };
    if (langText && langText !== 'ca' && langText !== 'es') return { ...base, problem: 'language' };
    if (fedText && !YES.includes(fedText) && !NO.includes(fedText)) return { ...base, problem: 'federated' };
    if (expiresText && !licenceExpiresOn) return { ...base, problem: 'licenceDate' };
    if (seen.has(email)) return { ...base, problem: 'duplicate' };
    seen.add(email);
    const row: ImportRow = {
      line,
      email,
      fullName,
      role,
      phone,
      language: langText === 'es' ? 'es' : 'ca',
      isFederated: YES.includes(fedText),
      licenceNumber: get(col.licence) || null,
      licenceExpiresOn,
    };
    return { ...base, row };
  });
  return { lines };
}

/** What happens to each line: `new` ones are signed up, `exists` (an account with that email) are left alone. */
export type ImportStatus = 'new' | 'exists' | 'invalid' | 'created' | 'error';
export type ImportResult = { line: number; email: string; fullName: string; status: ImportStatus; role?: ImportRole; problem?: ImportProblem };

/** `existing`: lower-case emails that already have an account. */
export function planImport(lines: ParsedLine[], existing: ReadonlySet<string>): ImportResult[] {
  return lines.map((l) => {
    const base = { line: l.line, email: l.email, fullName: l.fullName };
    if (!l.row) return { ...base, status: 'invalid', problem: l.problem };
    return { ...base, status: existing.has(l.email) ? 'exists' : 'new', role: l.row.role };
  });
}
