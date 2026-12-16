// Saving and offering the club password through the system password manager. Only the Android app
// has one we can drive (passwordManager.android.ts, Credential Manager); on the web the browser
// already offers it from the form's autoComplete, and iOS fills it through AutoFill. So: no-ops.
export type SavedPassword = { email: string; password: string };

export async function savePassword(_email: string, _password: string): Promise<void> {}

export async function pickSavedPassword(): Promise<SavedPassword | null> {
  return null;
}

export async function forgetSavedSession(): Promise<void> {}
