import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/auth/AuthProvider';
import {
  getMyLatestRequest,
  notifyPendingRequest,
  submitMembershipRequest,
  type MembershipRequest,
} from '@/membership/api';
import { getCatalogue } from '@/membership/fees';
import type { Catalogue } from '@/membership/licences';
import { MemberFormEditor } from '@/membership/MemberFormEditor';
import { formStatus, getFormYear, getMemberForm, memberFormDefaults, saveMemberForm, type StoredMemberForm } from '@/membership/memberForm';
import { clearRequestDraft, readRequestDraft } from '@/membership/requestDraft';
import { MOTIVATION_MAX } from '@/membership/requestSchema';
import { useLoader } from '@/lib/useLoader';
import { Screen } from '@/ui/Screen';
import { Body, Notice, Title } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { TextLink } from '@/ui/TextLink';

type Loaded = { latest: MembershipRequest | null; form: StoredMemberForm; year: number; catalogue: Catalogue | null };

/**
 * "Fer-me soci": the club's form («Fitxa d'inscripció») plus an optional motivation. Sending it
 * saves the form and creates the request. A request made at sign-up (one-step join) has no form
 * yet: the page asks for it, and saving it is enough (the request already exists).
 */
export default function MembershipScreen() {
  const { t } = useTranslation();
  const { profile, role, session, refreshProfile } = useAuth();
  // From the join form when it came back from Google (phone, motivation).
  const [draft] = useState(readRequestDraft);
  useEffect(() => clearRequestDraft(), []);
  const [motivation, setMotivation] = useState(draft.motivation ?? '');

  const fetchState = useCallback(async (): Promise<Loaded | null> => {
    if (!profile) return null;
    // The form's year follows the year open in Tresoreria (the fee the new soci will pay).
    const [latest, year] = await Promise.all([getMyLatestRequest(profile.id), getFormYear()]);
    const [form, catalogue] = await Promise.all([getMemberForm(profile.id, year), getCatalogue(year)]);
    return { latest, form, year, catalogue };
  }, [profile]);
  const { data, reload } = useLoader(fetchState);
  const latest = data?.latest;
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
        <TextLink href="/profile" label={t('memberForm.goToProfile')} />
      </Screen>
    );
  }
  if (!profile || !data) return null;

  const pending = latest?.status === 'pending';
  const status = formStatus(data.form, profile.phone);
  if (pending && status === 'complete') {
    return (
      <Screen>
        <Title>{t('membership.title')}</Title>
        <Notice>{t('membership.pending')}</Notice>
      </Screen>
    );
  }

  const initial = memberFormDefaults(data.form, { full_name: profile.full_name, phone: profile.phone ?? draft.phone ?? null });

  return (
    <Screen>
      <Title>{t('membership.title')}</Title>
      {latest?.status === 'rejected' ? <Notice tone="error">{t('membership.rejected')}</Notice> : null}
      {pending ? <Notice>{t('memberForm.pendingNeedsForm')}</Notice> : <Body>{t('membership.intro')}</Body>}
      <Body>{t('memberForm.intro', { year: data.year })}</Body>
      <MemberFormEditor
        initial={initial}
        email={session?.user.email}
        submitLabel={t(pending ? 'memberForm.save' : 'membership.submit')}
        savedMessage={null}
        year={data.year}
        catalogue={data.catalogue}
        onSubmit={async (v) => {
          await saveMemberForm(profile.id, v, data.year);
          if (!pending) {
            await submitMembershipRequest({
              // The request keeps the account's display name; NOM and COGNOMS stay apart in the form.
              fullName: profile.full_name.trim() || v.firstName.trim(),
              phone: v.phone.trim(),
              motivation: motivation.trim(),
            });
          }
          await refreshProfile();
          reload();
        }}
      >
        {pending ? null : (
          <TextField
            label={t('membership.motivation')}
            value={motivation}
            onChangeText={setMotivation}
            maxLength={MOTIVATION_MAX}
            multiline
            style={{ minHeight: 96, paddingTop: 12 }}
          />
        )}
      </MemberFormEditor>
    </Screen>
  );
}
