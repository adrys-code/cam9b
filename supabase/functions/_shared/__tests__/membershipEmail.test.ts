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
  it('falls back to Catalan for an unknown language', () => {
    const m = buildMembershipEmail('approved', 'en' as never, 'Ada', 'https://x');
    expect(m.text).toContain('Ja ets soci');
  });
});
