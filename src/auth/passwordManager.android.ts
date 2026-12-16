// Android: the Google password manager, through Credential Manager. Every call is best effort: if the
// person says no, closes the sheet, has nothing saved or the device has no provider, login still
// works the normal way, so errors are swallowed here and never reach the screen.
import { signIn, signOut, signUpWithPassword } from 'react-native-credentials-manager';

import type { SavedPassword } from './passwordManager';

export type { SavedPassword };

export async function savePassword(email: string, password: string): Promise<void> {
  try {
    await signUpWithPassword({ username: email, password });
  } catch {
    // Declined or no provider: nothing to do.
  }
}

export async function pickSavedPassword(): Promise<SavedPassword | null> {
  try {
    const credential: { type?: string; username?: string; password?: string } = await signIn(['password'], {});
    if (credential.type !== 'password' || !credential.username || !credential.password) return null;
    return { email: credential.username, password: credential.password };
  } catch {
    // Nothing saved, or the person closed the sheet.
    return null;
  }
}

export async function forgetSavedSession(): Promise<void> {
  try {
    await signOut();
  } catch {
    // Nothing to clear.
  }
}
