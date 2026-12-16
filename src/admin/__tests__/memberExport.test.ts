import { parseUserCsv } from '../../../supabase/functions/_shared/userImport';
import { initI18n } from '@/i18n';
import i18n from 'i18next';

import { exportFileName, membersCsv, membersReportHtml, type ExportMember } from '../memberExport';

jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));

beforeAll(() => initI18n('ca'));

const ada: ExportMember = {
  id: 'u1',
  fullName: 'Ada Pérez',
  email: 'ada@b.cat',
  role: 'member',
  phone: '+34 600 111 222',
  language: 'es',
  isFederated: true,
  licenceNumber: 'FEEC-1',
  licenceExpiresOn: '2027-12-31',
  createdAt: '2026-12-14T10:00:00Z',
};
const bernat: ExportMember = {
  ...ada,
  id: 'u2',
  fullName: 'Bernat; "el Gran"',
  email: 'bernat@b.cat',
  role: 'admin',
  phone: null,
  language: 'ca',
  isFederated: false,
  licenceNumber: null,
  licenceExpiresOn: null,
};
const carla: ExportMember = { ...bernat, id: 'u3', fullName: '=HYPERLINK("x")', email: 'carla@b.cat', role: 'user' };

describe('membersCsv', () => {
  it.each(['ca', 'es'] as const)('can be imported again as it is (%s)', (lang) => {
    const { lines, headerError } = parseUserCsv(membersCsv([ada, bernat], lang));
    expect(headerError).toBeUndefined();
    expect(lines.map((l) => l.problem)).toEqual([undefined, undefined]);
    expect(lines[0].row).toEqual(
      expect.objectContaining({
        email: 'ada@b.cat',
        fullName: 'Ada Pérez',
        role: 'member',
        phone: '+34 600 111 222',
        language: 'es',
        isFederated: true,
        licenceNumber: 'FEEC-1',
        licenceExpiresOn: '2027-12-31',
      }),
    );
    expect(lines[1].row).toEqual(expect.objectContaining({ fullName: 'Bernat; "el Gran"', role: 'admin', isFederated: false }));
  });

  it('opens in Excel: BOM, semicolons, headers in the language, dates as dd/mm/yyyy', () => {
    const csv = membersCsv([ada], 'ca');
    expect(csv.startsWith('﻿')).toBe(true);
    const [header, row] = csv.slice(1).split('\r\n');
    expect(header).toBe('Nom;Correu;Rol;Telèfon;Idioma;Federat;Llicència;Caducitat;Alta');
    expect(row).toBe('Ada Pérez;ada@b.cat;soci;+34 600 111 222;es;sí;FEEC-1;31/12/2027;14/12/2026');
    expect(membersCsv([ada], 'es').slice(1).split('\r\n')[0]).toBe('Nombre;Correo;Rol;Teléfono;Idioma;Federado;Licencia;Caducidad;Alta');
  });

  it('never lets a name run as a spreadsheet formula', () => {
    const row = membersCsv([carla], 'ca').slice(1).split('\r\n')[1];
    expect(row.startsWith(`"'=HYPERLINK(""x"")"`)).toBe(true);
  });
});

describe('membersReportHtml', () => {
  it('lists everyone in a printable table with the same columns, escaped', () => {
    const html = membersReportHtml({ rows: [ada, carla], t: i18n.t, lang: 'ca', title: 'Socis', generatedOn: '2026-12-16', fontFaceCss: '' });
    expect(html).toContain('<th>Nom</th>');
    expect(html).toContain('Ada Pérez');
    expect(html).toContain('31/12/2027');
    expect(html).toContain('=HYPERLINK(&quot;x&quot;)');
    expect(html).not.toContain('<script');
    expect(html).toContain('size: A4 landscape');
    expect(html).toContain('2 ');
  });

  it('has the print button only on screen', () => {
    const args = { rows: [ada], t: i18n.t, lang: 'ca', title: 'Socis', generatedOn: '2026-12-16', fontFaceCss: '' };
    expect(membersReportHtml(args)).toContain('id="print"');
    expect(membersReportHtml({ ...args, toolbar: false })).not.toContain('id="print"');
  });
});

it('names the files after the list and the day', () => {
  expect(exportFileName('Socis', '2026-12-16', 'csv')).toBe('cam-9b-socis-2026-12-16.csv');
  expect(exportFileName('Usuarios', '2026-12-16', 'pdf')).toBe('cam-9b-usuarios-2026-12-16.pdf');
});
