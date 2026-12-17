import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { utcToMadridParts } from '@/events/dates';
import { useNow } from '@/lib/useNow';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Notice } from '@/ui/Text';

import { MembershipError } from './api';
import type { Catalogue } from './licences';
import { checkMemberForm, type MemberFormErrors, type MemberFormInput } from './memberForm';
import { MemberFormFields } from './MemberFormFields';

/** Today in Madrid ('YYYY-MM-DD'), or a far date while pre-rendering (nothing is sent then). */
export function useToday(): string {
  const now = useNow();
  return now === null ? '2100-01-01' : utcToMadridParts(new Date(now).toISOString()).date;
}

type Props = {
  /** Starting values (mount it once they are loaded; key it to reset). */
  initial: MemberFormInput;
  email?: string | null;
  submitLabel: string;
  /** Saves the checked values; throw a MembershipError to show its message. */
  onSubmit: (value: MemberFormInput) => Promise<void>;
  /** Extra fields after the form (the request's motivation). */
  children?: ReactNode;
  /** Shown after a successful save (default "Desat"). Null to show nothing (the parent moves on). */
  savedMessage?: string | null;
  /** The form's year (getFormYear). */
  year: number;
  /** That year's prices (getCatalogue); null while Tresoreria has not set them. */
  catalogue: Catalogue | null;
  /** Without the licence questions (the profile's Fitxa: the licence is chosen in Quota). */
  withLicence?: boolean;
};

/**
 * The club's form with its own state: checks every field on send (Catalan/Spanish messages under
 * each one, then re-checks as the person corrects them), then calls onSubmit.
 */
export function MemberFormEditor({ initial, email, submitLabel, onSubmit, children, savedMessage, year, catalogue, withLicence = true }: Props) {
  const { t } = useTranslation();
  const today = useToday();
  const [value, setValue] = useState<MemberFormInput>(initial);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ tone: 'error' | 'success'; key: string } | null>(null);

  // Without the licence questions they are not checked (nor sent: the caller saves the details only).
  const checked = checkMemberForm(withLicence ? value : { ...value, federate: false, federation: '', code: '' }, today);
  const errors: MemberFormErrors | undefined = tried && !checked.ok ? checked.errors : undefined;

  const submit = async () => {
    setTried(true);
    setStatus(null);
    if (!checked.ok) {
      setStatus({ tone: 'error', key: 'memberForm.errors.check' });
      return;
    }
    setBusy(true);
    try {
      await onSubmit(checked.value);
      if (savedMessage !== null) setStatus({ tone: 'success', key: savedMessage ?? 'common.saved' });
    } catch (e) {
      setStatus({ tone: 'error', key: e instanceof MembershipError ? e.key : 'common.error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: space.md }}>
      <MemberFormFields value={value} onChange={(patch) => setValue((v) => ({ ...v, ...patch }))} errors={errors} email={email} today={today} year={year} catalogue={catalogue} withLicence={withLicence} />
      {children}
      {status ? <Notice tone={status.tone}>{t(status.key)}</Notice> : null}
      <Button label={submitLabel} variant="accent" onPress={() => void submit()} loading={busy} />
    </View>
  );
}
