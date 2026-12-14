import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/auth/AuthProvider';
import { getMyLatestRequest, MembershipError, submitMembershipRequest, type MembershipRequest } from '@/membership/api';
import { useLoader } from '@/lib/useLoader';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Body, Notice, Title } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { Toggle } from '@/ui/Toggle';

export default function MembershipScreen() {
  const { t } = useTranslation();
  const { profile, role } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [isFederated, setIsFederated] = useState(profile?.is_federated ?? false);
  const [motivation, setMotivation] = useState('');
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const fetchLatest = useCallback(
    async (): Promise<MembershipRequest | null> => (profile ? getMyLatestRequest(profile.id) : null),
    [profile],
  );
  const { data: latest, reload } = useLoader(fetchLatest);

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

  const canSubmit = fullName.trim().length > 0 && /^\+?[\d\s]{9,15}$/.test(phone.trim());
  const submit = async () => {
    setBusy(true);
    setErrorKey(null);
    try {
      await submitMembershipRequest({ fullName: fullName.trim(), phone: phone.trim(), isFederated, motivation: motivation.trim() });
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
      <TextField label={t('profile.phone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <Toggle label={t('profile.federated')} value={isFederated} onChange={setIsFederated} />
      <TextField label={t('membership.motivation')} value={motivation} onChangeText={setMotivation} multiline style={{ minHeight: 96, paddingTop: 12 }} />
      {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
      <Button label={t('membership.submit')} variant="accent" onPress={submit} loading={busy} disabled={!canSubmit} />
    </Screen>
  );
}
