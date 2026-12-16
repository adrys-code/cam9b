import { MAX_IMPORT_ROWS, parseUserCsv, planImport } from '../userImport';

describe('parseUserCsv', () => {
  it('reads the columns by header name, in any order, with , or ; and quotes', () => {
    const csv = 'Nom;Email;Rol;Telèfon;Idioma\n"Puig, Anna";Anna@Test.cat ;soci;600 000 000;es\nBernat;bernat@test.cat;Admin;;\n';
    const { lines, headerError } = parseUserCsv(csv);
    expect(headerError).toBeUndefined();
    expect(lines.map((l) => l.row)).toEqual([
      { line: 2, email: 'anna@test.cat', fullName: 'Puig, Anna', role: 'member', phone: '600 000 000', language: 'es', isFederated: false, licenceNumber: null, licenceExpiresOn: null },
      { line: 3, email: 'bernat@test.cat', fullName: 'Bernat', role: 'admin', phone: null, language: 'ca', isFederated: false, licenceNumber: null, licenceExpiresOn: null },
    ]);
  });

  it('takes the role in Catalan, Spanish or English', () => {
    const csv = 'email,nom,rol\na@x.cat,A,usuari\nb@x.cat,B,socio\nc@x.cat,C,member\nd@x.cat,D,administrador\ne@x.cat,E,user';
    expect(parseUserCsv(csv).lines.map((l) => l.row?.role)).toEqual(['user', 'member', 'member', 'admin', 'user']);
  });

  it('marks each bad line with its problem and keeps the good ones', () => {
    const csv = [
      'email,nom,rol,telefon,idioma',
      'not-an-email,A,soci,,',
      'b@x.cat,,soci,,',
      'c@x.cat,C,president,,',
      'd@x.cat,D,soci,12,',
      'e@x.cat,E,soci,,fr',
      'f@x.cat,F,soci,,',
      'F@x.cat,F bis,soci,,',
      '',
    ].join('\n');
    const { lines } = parseUserCsv(csv);
    expect(lines.map((l) => [l.line, l.problem ?? 'ok'])).toEqual([
      [2, 'email'],
      [3, 'name'],
      [4, 'role'],
      [5, 'phone'],
      [6, 'language'],
      [7, 'ok'],
      [8, 'duplicate'],
    ]);
  });

  it('reads the optional federation columns: federat (sí/no), llicència and caducitat (dd/mm/aaaa or aaaa-mm-dd)', () => {
    const csv = [
      'email,nom,rol,federat,llicencia,caducitat',
      'a@x.cat,A,soci,sí,FEEC-123,31/12/2026',
      'b@x.cat,B,soci,no,,',
      'c@x.cat,C,soci,Si,,2027-03-01',
      'd@x.cat,D,soci,potser,,',
      'e@x.cat,E,soci,si,,31/02/2026',
      'f@x.cat,F,soci,,,',
    ].join('\n');
    const { lines } = parseUserCsv(csv);
    expect(lines[0].row).toMatchObject({ isFederated: true, licenceNumber: 'FEEC-123', licenceExpiresOn: '2026-12-31' });
    expect(lines[1].row).toMatchObject({ isFederated: false, licenceNumber: null, licenceExpiresOn: null });
    expect(lines[2].row).toMatchObject({ isFederated: true, licenceExpiresOn: '2027-03-01' });
    expect(lines[3].problem).toBe('federated');
    expect(lines[4].problem).toBe('licenceDate');
    expect(lines[5].row).toMatchObject({ isFederated: false });
  });

  it('needs the email, nom and rol columns', () => {
    expect(parseUserCsv('email,nom\na@x.cat,A').headerError).toBe('columns');
    expect(parseUserCsv('').headerError).toBe('empty');
  });

  it('refuses a file over the limit', () => {
    const rows = Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => `u${i}@x.cat,U${i},usuari`);
    expect(parseUserCsv(['email,nom,rol', ...rows].join('\n')).headerError).toBe('tooMany');
  });

  it('ignores a byte-order mark and Windows line ends (Excel exports)', () => {
    const { lines } = parseUserCsv('﻿email;nom;rol\r\na@x.cat;A;soci\r\n');
    expect(lines[0].row?.email).toBe('a@x.cat');
  });
});

describe('buildInviteEmail', () => {
  const { buildInviteEmail, inviteLink } = jest.requireActual('../inviteEmail');
  it('links to the site callback with the invite token, which leads to choosing a password', () => {
    expect(inviteLink('https://cam9b.pages.dev/', 'abc+/=')).toBe('https://cam9b.pages.dev/auth/callback?token_hash=abc%2B%2F%3D&type=invite');
  });

  it('welcomes the person in their language, says their role and gives the link', () => {
    const ca = buildInviteEmail('ca', { name: 'Anna', role: 'member', link: 'https://x/auth/callback?token_hash=t&type=invite' });
    expect(ca.subject).toBe('Benvingut/da al CAM 9B');
    expect(ca.text).toContain('Hola Anna');
    expect(ca.text).toContain('com a soci/a');
    expect(ca.text).toContain('https://x/auth/callback?token_hash=t&type=invite');
    expect(ca.html).toContain('Crea la contrasenya');
    const es = buildInviteEmail('es', { name: 'Anna', role: 'admin', link: 'https://x' });
    expect(es.subject).toBe('Bienvenido/a al CAM 9B');
    expect(es.text).toContain('como administrador/a');
    expect(buildInviteEmail('ca', { name: 'Uri', role: 'user', link: 'https://x' }).text).not.toContain('com a');
  });
});

describe('planImport', () => {
  it('creates the new valid lines, skips accounts that already exist and reports the bad ones', () => {
    const { lines } = parseUserCsv('email,nom,rol\nnew@x.cat,New,soci\nOLD@x.cat,Old,soci\nbad,Bad,soci');
    expect(planImport(lines, new Set(['old@x.cat']))).toEqual([
      { line: 2, email: 'new@x.cat', fullName: 'New', status: 'new', role: 'member' },
      { line: 3, email: 'old@x.cat', fullName: 'Old', status: 'exists', role: 'member' },
      { line: 4, email: 'bad', fullName: 'Bad', status: 'invalid', problem: 'email' },
    ]);
  });
});
