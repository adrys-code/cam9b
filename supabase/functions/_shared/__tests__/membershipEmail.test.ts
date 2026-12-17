import { buildMembershipEmail } from '../membershipEmail';

describe('buildMembershipEmail', () => {
  it('writes the approval in Catalan', () => {
    const m = buildMembershipEmail('approved', 'ca', 'Ada', 'https://cam9b.pages.dev');
    expect(m.subject).toContain('CAM 9B');
    expect(m.text).toContain('Ada');
    expect(m.text).toContain('Ja ets soci');
    expect(m.text).toContain('https://cam9b.pages.dev');
  });
  it('writes the approval in Spanish', () => {
    const m = buildMembershipEmail('approved', 'es', 'Ada', 'https://cam9b.pages.dev');
    expect(m.text).toContain('Ya eres socio');
  });
  it('writes the rejection without blaming the requester', () => {
    const m = buildMembershipEmail('rejected', 'ca', 'Ada', 'https://cam9b.pages.dev');
    expect(m.subject).toContain('CAM 9B');
    expect(m.text).toContain('Ada');
  });
  it('tells the admin who asked to join', () => {
    const m = buildMembershipEmail('new_request', 'ca', 'Pere Usuari', 'https://cam9b.pages.dev');
    expect(m.text).toContain('Pere Usuari');
    expect(m.text).toContain('https://cam9b.pages.dev/admin/requests');
  });
  it('names who asked to join in the admins\' subject (and so in the push), by first name', () => {
    const site = 'https://cam9b.pages.dev';
    expect(buildMembershipEmail('new_request', 'ca', 'Pere Usuari', site, 'pere@x.cat').subject).toBe('CAM 9B · Pere vol fer-se soci/a');
    expect(buildMembershipEmail('new_request', 'es', 'Pere Usuari', site).subject).toBe('CAM 9B · Pere quiere hacerse socio/a');
    expect(buildMembershipEmail('new_request', 'ca', ' ', site, 'pere.u@x.cat').subject).toBe('CAM 9B · pere.u vol fer-se soci/a');
    expect(buildMembershipEmail('new_request', 'ca', '', site, null).subject).toBe('CAM 9B · Nova sol·licitud de soci');
    expect(buildMembershipEmail('new_request', 'es', '', site).subject).toBe('CAM 9B · Nueva solicitud de socio');
  });
  it('does not change the subjects sent to the requester', () => {
    expect(buildMembershipEmail('approved', 'ca', 'Ada', 'https://x', 'ada@x.cat').subject).toBe('CAM 9B · Benvingut/da al club!');
    expect(buildMembershipEmail('rejected', 'es', 'Ada', 'https://x', 'ada@x.cat').subject).toBe('CAM 9B · Sobre tu solicitud');
  });
  it('falls back to Catalan for an unknown language', () => {
    const m = buildMembershipEmail('approved', 'en' as never, 'Ada', 'https://x');
    expect(m.text).toContain('Ja ets soci');
  });
});

describe('buildMembershipEmail html', () => {
  const LOGO = 'https://cam9b.pages.dev/email/logo.png';

  it('is a branded page with the logo and the site as a button', () => {
    const m = buildMembershipEmail('approved', 'ca', 'Ada', 'https://cam9b.pages.dev/');
    expect(m.html).toContain(`src="${LOGO}"`);
    expect(m.html).toMatch(/<a href="https:\/\/cam9b\.pages\.dev"[^>]*>/);
    expect(m.html).toContain('Ja ets soci');
    expect(m.html).toContain('lang="ca"');
  });

  it('links the admin to the requests page', () => {
    const m = buildMembershipEmail('new_request', 'es', 'Pere', 'https://cam9b.pages.dev');
    expect(m.html).toMatch(/<a href="https:\/\/cam9b\.pages\.dev\/admin\/requests"[^>]*>/);
    expect(m.html).toContain('lang="es"');
  });

  it('escapes the name', () => {
    const m = buildMembershipEmail('new_request', 'ca', '<b>Tom & Jerry</b>', 'https://cam9b.pages.dev');
    expect(m.html).toContain('&lt;b&gt;Tom &amp; Jerry&lt;/b&gt;');
    expect(m.html).not.toContain('<b>Tom');
    expect(m.text).toContain('<b>Tom & Jerry</b>');
  });
});
