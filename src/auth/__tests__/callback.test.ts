import { landingFor, planCallback, safeNext } from '../callback';

describe('safeNext', () => {
  it('keeps a same-site path', () => expect(safeNext('/profile')).toBe('/profile'));
  it('rejects protocol-relative URLs', () => expect(safeNext('//evil.example')).toBe('/'));
  it('rejects absolute URLs', () => expect(safeNext('https://evil.example')).toBe('/'));
  it('defaults to home', () => expect(safeNext(undefined)).toBe('/'));
  it('keeps a path with a query', () => expect(safeNext('/membership?x=1')).toBe('/membership?x=1'));
  it('rejects backslashes (browsers read /\\ as //)', () => {
    expect(safeNext('/\\evil.example')).toBe('/');
    expect(safeNext('/a\\b')).toBe('/');
  });
  it('rejects control characters and whitespace that browsers strip', () => {
    expect(safeNext('/\t/evil.example')).toBe('/');
    expect(safeNext('/\n/evil.example')).toBe('/');
    expect(safeNext('/ /evil.example')).toBe('/');
  });
  it('rejects schemes', () => {
    expect(safeNext('javascript:alert(1)')).toBe('/');
    expect(safeNext('mailto:a@b.cat')).toBe('/');
  });
  it('rejects non-strings and empty', () => {
    expect(safeNext('')).toBe('/');
    expect(safeNext(['/membership'])).toBe('/');
  });
});

describe('landingFor', () => {
  const join = { join: { phone: '600111222' } };
  it('sends a freshly confirmed join sign-up to the membership page', () => {
    expect(landingFor({ kind: 'verify', tokenHash: 'a', type: 'email', next: '/' }, join)).toBe('/membership');
    expect(landingFor({ kind: 'verify', tokenHash: 'a', type: 'signup', next: '/' }, join)).toBe('/membership');
  });
  it('keeps an explicit next', () => {
    expect(landingFor({ kind: 'verify', tokenHash: 'a', type: 'email', next: '/profile' }, join)).toBe('/profile');
  });
  it('does not touch recovery links', () => {
    expect(landingFor({ kind: 'verify', tokenHash: 'a', type: 'recovery', next: '/reset-password' }, join)).toBe('/reset-password');
  });
  it('goes home without join metadata', () => {
    expect(landingFor({ kind: 'verify', tokenHash: 'a', type: 'email', next: '/' }, {})).toBe('/');
    expect(landingFor({ kind: 'verify', tokenHash: 'a', type: 'email', next: '/' }, undefined)).toBe('/');
  });
  it('also handles a confirmation that comes back as a PKCE code (default email template)', () => {
    expect(landingFor({ kind: 'exchange', code: 'c', next: '/' }, join)).toBe('/membership');
  });
  it('leaves email changes alone', () => {
    expect(landingFor({ kind: 'verify', tokenHash: 'a', type: 'email_change', next: '/' }, join)).toBe('/');
  });
  it('uses next for OAuth returns', () => {
    expect(landingFor({ kind: 'exchange', code: 'c', next: '/membership' }, {})).toBe('/membership');
  });
});

describe('planCallback', () => {
  it('verifies a token_hash email link (works on any device)', () => {
    expect(planCallback({ token_hash: 'abc', type: 'email' }, false)).toEqual({
      kind: 'verify', tokenHash: 'abc', type: 'email', next: '/',
    });
  });
  it('sends recovery links to the reset page', () => {
    expect(planCallback({ token_hash: 'abc', type: 'recovery' }, false)).toEqual({
      kind: 'verify', tokenHash: 'abc', type: 'recovery', next: '/reset-password',
    });
  });
  it('sends invite links (bulk sign-up by the admins) to choose a password', () => {
    expect(planCallback({ token_hash: 'abc', type: 'invite' }, false)).toEqual({
      kind: 'verify', tokenHash: 'abc', type: 'invite', next: '/reset-password',
    });
  });
  it('ignores unknown otp types', () => {
    expect(planCallback({ token_hash: 'abc', type: 'magiclink-x' }, false)).toEqual({ kind: 'fail' });
  });
  it('exchanges a PKCE code', () => {
    expect(planCallback({ code: 'c1', next: '/profile' }, false)).toEqual({ kind: 'exchange', code: 'c1', next: '/profile' });
  });
  it('skips the exchange when a session already exists (native OAuth already exchanged)', () => {
    expect(planCallback({ code: 'c1' }, true)).toEqual({ kind: 'go', next: '/' });
  });
  it('fails without code or token', () => expect(planCallback({}, false)).toEqual({ kind: 'fail' }));
});
