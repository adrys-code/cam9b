import { planCallback, safeNext } from '../callback';

describe('safeNext', () => {
  it('keeps a same-site path', () => expect(safeNext('/profile')).toBe('/profile'));
  it('rejects protocol-relative URLs', () => expect(safeNext('//evil.example')).toBe('/'));
  it('rejects absolute URLs', () => expect(safeNext('https://evil.example')).toBe('/'));
  it('defaults to home', () => expect(safeNext(undefined)).toBe('/'));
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
