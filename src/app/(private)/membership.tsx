import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/auth/AuthProvider';
import {
  getMyLatestRequest,
  MembershipError,
  notifyPendingRequest,
  submitMembershipRequest,
  type MembershipRequest,
} from '@/membership/api';
import { clearRequestDraft, readRequestDraft } from '@/membership/requestDraft';
import { RequestFields } from '@/membership/RequestFields';
import { requestFieldsSchema, type RequestFieldsInput } from '@/membership/requestSchema';
import { useLoader } from '@/lib/useLoader';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Body, Notice, Title } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

export default function MembershipScreen() {
  const { t } = useTranslation();
  const { profile, role } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  // Prefilled from the profile, and from the join form when it came back from Google.
  const [fields, setFields] = useState<RequestFieldsInput>(() => ({
    phone: profile?.phone ?? '',
    isFederated: profile?.is_federated ?? false,
    motivation: '',
    ...readRequestDraft(),
  }));
  useEffect(() => clearRequestDraft(), []);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const fetchLatest = useCallback(
    async (): Promise<MembershipRequest | null> => (profile ? getMyLatestRequest(profile.id) : null),
    [profile],
  );
  const { data: latest, reload } = useLoader(fetchLatest);
  // A request created at sign-up (join form, confirmations off) is announced here.
  const unannounced = latest?.status === 'pending' && !latest.notified_at;
  useEffect(() => {
    if (unannounced && profile) void notifyPendingRequest(profile.id);
  }, [unannounced, profile]);

  if (role === 'member' || role === 'admin') {
    return (
      <Screen>
        <Title>{t('membership.title')}</Title>
        <Notice tone="success">{t('membership.alreadyMember')}</Notice>
      </Screen>
    );
  }
  if (latest === undefined) return null;
  if (latest?.status === 'pending') {
    return (
      <Screen>
        <Title>{t('membership.title')}</Title>
        <Notice>{t('membership.pending')}</Notice>
      </Screen>
    );
  }

  const parsed = requestFieldsSchema.safeParse(fields);
  const canSubmit = fullName.trim().length > 0 && parsed.success;
  const submit = async () => {
    if (!parsed.success) return;
    setBusy(true);
    setErrorKey(null);
    try {
      await submitMembershipRequest({ fullName: fullName.trim(), ...parsed.data });
      reload();
    } catch (e) {
      setErrorKey(e instanceof MembershipError ? e.key : 'common.error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Title>{t('membership.title')}</Title>
      {latest?.status === 'rejected' ? <Notice tone="error">{t('membership.rejected')}</Notice> : null}
      <Body>{t('membership.intro')}</Body>
      <TextField label={t('auth.fullName')} value={fullName} onChangeText={setFullName} />
      <RequestFields value={fields} onChange={(patch) => setFields((f) => ({ ...f, ...patch }))} />
      {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
      <Button label={t('membership.submit')} variant="accent" onPress={submit} loading={busy} disabled={!canSubmit} />
    </Screen>
  );
}
