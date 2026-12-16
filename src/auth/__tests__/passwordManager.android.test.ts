import { signIn, signOut, signUpWithPassword } from 'react-native-credentials-manager';

import { forgetSavedSession, pickSavedPassword, savePassword } from '@/auth/passwordManager.android';

jest.mock('react-native-credentials-manager', () => ({
  signIn: jest.fn(),
  signOut: jest.fn(),
  signUpWithPassword: jest.fn(),
}));

const mockSignIn = signIn as jest.Mock;
const mockSignOut = signOut as jest.Mock;
const mockSave = signUpWithPassword as jest.Mock;

beforeEach(() => jest.clearAllMocks());

describe('savePassword', () => {
  it('offers to save the email and password in the Google password manager', async () => {
    mockSave.mockResolvedValue({ type: 'password', success: true });
    await savePassword('ada@b.cat', 'abc12345');
    expect(mockSave).toHaveBeenCalledWith({ username: 'ada@b.cat', password: 'abc12345' });
  });

  it('never throws when the person declines or the device has no manager', async () => {
    mockSave.mockRejectedValue(new Error('CREDENTIAL_ERROR'));
    await expect(savePassword('ada@b.cat', 'abc12345')).resolves.toBeUndefined();
  });
});

describe('pickSavedPassword', () => {
  it('asks only for saved passwords and returns the chosen one', async () => {
    mockSignIn.mockResolvedValue({ type: 'password', username: 'ada@b.cat', password: 'abc12345' });
    await expect(pickSavedPassword()).resolves.toEqual({ email: 'ada@b.cat', password: 'abc12345' });
    expect(mockSignIn).toHaveBeenCalledWith(['password'], {});
  });

  it('returns null when there is nothing saved or the person closes the sheet', async () => {
    mockSignIn.mockRejectedValue(new Error('ERROR'));
    await expect(pickSavedPassword()).resolves.toBeNull();
  });

  it('returns null for anything that is not a complete password', async () => {
    mockSignIn.mockResolvedValue({ type: 'password', username: 'ada@b.cat', password: '' });
    await expect(pickSavedPassword()).resolves.toBeNull();
    mockSignIn.mockResolvedValue({ type: 'google-signin', idToken: 'x' });
    await expect(pickSavedPassword()).resolves.toBeNull();
  });
});

describe('forgetSavedSession', () => {
  it('clears the credential state so the next login does not pick an account by itself', async () => {
    mockSignOut.mockResolvedValue(null);
    await forgetSavedSession();
    expect(mockSignOut).toHaveBeenCalled();
  });

  it('never throws', async () => {
    mockSignOut.mockRejectedValue(new Error('ERROR'));
    await expect(forgetSavedSession()).resolves.toBeUndefined();
  });
});
