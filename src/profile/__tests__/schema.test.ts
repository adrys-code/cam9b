import { profileSchema } from '../schema';

const base = {
  fullName: 'Ada Lovelace',
  phone: '',
  language: 'ca' as const,
  isFederated: false,
  licenceNumber: '',
  licenceExpiresOn: '',
};

describe('profileSchema', () => {
  it('accepts Spanish phone formats', () => {
    expect(profileSchema.safeParse({ ...base, phone: '+34 600 000 000' }).success).toBe(true);
    expect(profileSchema.safeParse({ ...base, phone: '600000000' }).success).toBe(true);
  });
  it('rejects a phone with letters', () => {
    expect(profileSchema.safeParse({ ...base, phone: 'abc' }).success).toBe(false);
  });
  it('allows an empty phone', () => {
    expect(profileSchema.safeParse(base).success).toBe(true);
  });
  it('requires a valid licence expiry date when federated', () => {
    expect(profileSchema.safeParse({ ...base, isFederated: true, licenceExpiresOn: '' }).success).toBe(false);
    expect(profileSchema.safeParse({ ...base, isFederated: true, licenceExpiresOn: '2027-13-01' }).success).toBe(false);
    expect(profileSchema.safeParse({ ...base, isFederated: true, licenceExpiresOn: '2027-12-31' }).success).toBe(true);
  });
  it('does not require licence data when not federated', () => {
    expect(profileSchema.safeParse({ ...base, isFederated: false, licenceExpiresOn: '' }).success).toBe(true);
  });
});
