import { loginSchema, registerSchema, resetSchema } from '../schemas';

describe('registerSchema', () => {
  const valid = { email: 'a@b.cat', password: 'abc12345', fullName: 'Ada' };
  it('accepts a valid registration', () => {
    expect(registerSchema.safeParse(valid).success).toBe(true);
  });
  it('rejects an invalid email', () => {
    expect(registerSchema.safeParse({ ...valid, email: 'nope' }).success).toBe(false);
  });
  it('rejects passwords shorter than 8 characters', () => {
    expect(registerSchema.safeParse({ ...valid, password: 'short' }).success).toBe(false);
  });
  it('rejects an empty name', () => {
    expect(registerSchema.safeParse({ ...valid, fullName: '  ' }).success).toBe(false);
  });
  it('trims and lowercases the email', () => {
    const r = registerSchema.parse({ ...valid, email: '  Ada@B.Cat ' });
    expect(r.email).toBe('ada@b.cat');
  });
});

describe('loginSchema', () => {
  it('requires email and password', () => {
    expect(loginSchema.safeParse({ email: 'a@b.cat', password: '' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'a@b.cat', password: 'x' }).success).toBe(true);
  });
});

describe('resetSchema', () => {
  it('requires matching passwords of at least 8 characters', () => {
    expect(resetSchema.safeParse({ password: 'abc12345', confirm: 'abc12345' }).success).toBe(true);
    expect(resetSchema.safeParse({ password: 'abc12345', confirm: 'abc12346' }).success).toBe(false);
  });
});
