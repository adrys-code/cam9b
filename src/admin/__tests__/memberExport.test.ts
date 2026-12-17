import { parseUserCsv } from '../../../supabase/functions/_shared/userImport';
import { initI18n } from '@/i18n';
import i18n from 'i18next';

import type { Catalogue } from '@/membership/licences';

import { exportFileName, membersCsv, membersReportHtml, type ExportMember } from '../memberExport';

jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));

beforeAll(() => initI18n('ca'));

/** The export year's prices as Tresoreria has them (getCatalogue). */
const CAT_2027: Catalogue = {
  year: 2027,
  clubFeeCents: 3000,
  licences: {
    feec: { A: 6605, B: 8090, C: 13520, D: 20320, E: 118815 },
    fedme: { A: 8155, B: 9640, C: 15070, D: 21870, E: 120365 },
  },
};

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
    expect(header).toBe(
      'Nom;Correu;Rol;Telèfon;Idioma;Federat;Llicència;Caducitat;Alta;Nom (fitxa);Cognoms;DNI/NIE/Passaport;Data de naixement;Adreça;Es federa;Tipus llicència;Part federació;Quota CAM9B;Total;WhatsApp;Consentiment',
    );
    expect(row).toBe('Ada Pérez;ada@b.cat;soci;+34 600 111 222;es;sí;FEEC-1;31/12/2027;14/12/2026;;;;;;;;;;;;');
    expect(membersCsv([ada], 'es').slice(1).split('\r\n')[0]).toMatch(/^Nombre;Correo;Rol;Teléfono;Idioma;Federado;Licencia;Caducidad;Alta;Nombre \(ficha\);Apellidos;DNI/);
  });

  it('adds the club form and the year\'s licence with its amounts (fake data)', () => {
    const withForm: ExportMember = {
      ...ada,
      firstName: 'Ada',
      lastName: 'Pérez Prova',
      idDocument: '00000000T',
      birthDate: '1990-05-04',
      address: 'Carrer Fals 1, 08000 Enlloc',
      whatsapp: true,
      consentAt: '2026-12-20T10:00:00Z',
      licenceYear: 2027,
      licenceFederation: 'fedme',
      licenceCode: 'B',
    };
    const row = membersCsv([withForm, { ...withForm, licenceFederation: null, licenceCode: null, whatsapp: false }], 'ca', CAT_2027).slice(1).split('\r\n');
    expect(row[1].split(';').slice(9)).toEqual([
      'Ada', 'Pérez Prova', '00000000T', '04/05/1990', 'Carrer Fals 1, 08000 Enlloc', 'sí', 'FEDME B', '96,40', '30,00', '126,40', 'sí', '20/12/2026',
    ]);
    expect(row[2].split(';').slice(14, 21)).toEqual(['no', '', '0,00', '30,00', '30,00', 'no', '20/12/2026']);
    // Still imports.
    expect(parseUserCsv(membersCsv([withForm], 'ca', CAT_2027)).lines[0].problem).toBeUndefined();
    // Without that year's prices (not set in Tresoreria): the choice, no amounts.
    const bare = membersCsv([withForm], 'ca', null).slice(1).split('\r\n')[1];
    expect(bare.split(';').slice(14, 19)).toEqual(['sí', 'FEDME B', '', '', '']);
    // Prices of another year never apply.
    expect(membersCsv([withForm], 'ca', { ...CAT_2027, year: 2028 }).slice(1).split('\r\n')[1]).toBe(bare);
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
