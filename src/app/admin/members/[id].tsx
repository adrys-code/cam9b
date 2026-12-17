import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AdminTabs } from '@/admin/AdminTabs';
import { MemberEditForm } from '@/admin/MemberEditForm';
import { useAuth } from '@/auth/AuthProvider';
import { useNowYear } from '@/events/useNowYear';
import { getMember, setMemberAvatar, type AdminMember } from '@/membership/adminMember';
import { MembershipError } from '@/membership/api';
import { getMyFee } from '@/membership/fees';
import { LicenceSection } from '@/membership/LicenceSection';
import { getFormYear } from '@/membership/memberForm';
import { MemberFormSection } from '@/membership/MemberFormSection';
import { useLoader } from '@/lib/useLoader';
import { useAvatarEditor } from '@/profile/AvatarPicker';
import { ProfileTop } from '@/profile/ProfileTop';
import { space } from '@/theme/tokens';
import { BackLink } from '@/ui/BackLink';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Chip';
import { MonoLabel } from '@/ui/MonoLabel';
import { Screen } from '@/ui/Screen';
import { SubTabs } from '@/ui/SubTabs';
import { Body, Notice } from '@/ui/Text';

type Loaded = { member: AdminMember | null } | { errorKey: string };

const TABS = ['fitxa', 'quota', 'compte'] as const;
type Tab = (typeof TABS)[number];

/** `?year=2027` from the list keeps its chosen fee year; otherwise the current one. */
function parseYear(raw: string | undefined): number | undefined {
  return raw && /^\d{4}$/.test(raw) ? Number(raw) : undefined;
}

/**
 * Admin page for one member (/admin/members/<id>), laid out like the member's own profile: photo,
 * name and role chips on top, then Fitxa (the club's form, the federation card), Quota (the year's
 * licence, which the junta may change even once paid) and Compte (the account fields and the
 * role, the only place the role changes). Fees are marked in Tresoreria → Quotes.
 */
export default function AdminMemberScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ id: string; year?: string; tab?: string }>();
  const id = params.id;
  const { profile, refreshProfile } = useAuth();
  const nowYear = useNowYear();
  const year = parseYear(params.year) ?? nowYear;
  const fetchMember = useCallback(async (): Promise<Loaded | null> => {
    // Pre-render (no id, no clock yet): nothing to load.
    if (!id || year === undefined) return null;
    try {
      return { member: await getMember(id, year) };
    } catch (e) {
      return { errorKey: e instanceof MembershipError ? e.key : 'common.error' };
    }
  }, [id, year]);
  const { data, reload } = useLoader(fetchMember);
  const member = data && 'member' in data ? data.member : undefined;

  return (
    <Screen maxWidth={720}>
      <AdminTabs />
      <BackLink href="/admin/members" label={t('admin.membersTitle')} tone="paper" />
      {data && 'errorKey' in data ? <Notice tone="error">{t(data.errorKey)}</Notice> : null}
      {data && 'member' in data && data.member === null ? <Notice tone="error">{t('admin.errors.memberNotFound')}</Notice> : null}
      {!data ? <Notice>{t('common.loading')}</Notice> : null}
      {member ? (
        <MemberBody
          member={member}
          initialTab={TABS.includes(params.tab as Tab) ? (params.tab as Tab) : 'fitxa'}
          isSelf={member.id === profile?.id}
          reload={reload}
          refreshProfile={refreshProfile}
        />
      ) : null}
    </Screen>
  );
}

function MemberBody({
  member,
  initialTab,
  isSelf,
  reload,
  refreshProfile,
}: {
  member: AdminMember;
  initialTab: Tab;
  isSelf: boolean;
  reload: () => void;
  refreshProfile: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  // Shown here, not in the form: a role change remounts the form (see its key).
  const [saved, setSaved] = useState(false);
  const avatar = useAvatarEditor({
    userId: member.id,
    path: member.avatar_path,
    name: member.full_name,
    email: member.email,
    onSave: async (path) => {
      await setMemberAvatar(member.id, path);
      reload();
      if (isSelf) await refreshProfile();
    },
  });

  const run = async (fn: () => Promise<void>) => {
    setErrorKey(null);
    setSaved(false);
    try {
      await fn();
      reload();
      if (isSelf) await refreshProfile();
    } catch (e) {
      setErrorKey(e instanceof MembershipError ? e.key : 'common.error');
    }
  };

  const licence =
    member.is_federated && member.licence_expires_on
      ? `${t('admin.federated')} · ${t('admin.member.licenceUntil', { date: member.licence_expires_on })}`
      : t(member.is_federated ? 'admin.federated' : 'admin.notFederated');

  return (
    <>
      <ProfileTop
        name={member.full_name || '—'}
        role={member.role}
        avatar={avatar}
        aside={avatar.hasPhoto ? <Button label={t('profile.removeAvatar')} variant="ghost" compact onPress={() => void avatar.remove()} /> : null}
      />

      <SubTabs
        label={t('profile.tabs.label')}
        value={tab}
        onChange={(next) => {
          setTab(next);
          router.setParams({ tab: next });
        }}
        tabs={TABS.map((value) => ({ value, label: t(`profile.tabs.${value}`) }))}
      />

      {tab === 'fitxa' ? (
        <>
          <MemberFormSection compact admin userId={member.id} profile={member} email={member.email} onSaved={() => run(async () => undefined)} />
          <View style={styles.pane}>
            <MonoLabel>{t('profile.licenceTitle')}</MonoLabel>
            <Body>{licence}</Body>
          </View>
        </>
      ) : null}

      {tab === 'quota' ? <MemberQuota userId={member.id} /> : null}

      {tab === 'compte' ? (
        <View style={styles.pane}>
          <MonoLabel tone="muted">{t('auth.email')}</MonoLabel>
          <Body>{member.email}</Body>
          <Notice>{t('admin.member.emailReadOnly')}</Notice>
          {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
          <MonoLabel tone="muted">{t('admin.member.editTitle')}</MonoLabel>
          {/* The role is chosen here, the same for everyone (no separate role buttons). Keyed by role so a saved change resets it. */}
          <MemberEditForm
            key={`${member.id}:${member.role}:${member.full_name}:${member.phone ?? ''}`}
            member={member}
            onSaved={async () => {
              await run(async () => undefined);
              setSaved(true);
            }}
          />
          {saved ? <Notice tone="success">{t('common.saved')}</Notice> : null}
        </View>
      ) : null}
    </>
  );
}

/** The member's Quota tab as the junta sees it: paid or pending for the open year, and the licence. */
function MemberQuota({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const load = useCallback(async () => {
    const year = await getFormYear();
    return getMyFee(userId, year);
  }, [userId]);
  const { data: fee } = useLoader(load);
  if (!fee) return null;
  const paid = !!fee.paidOn;
  return (
    <View style={styles.pane}>
      <View style={styles.row}>
        <Chip kind={paid ? 'success' : 'mustard'} size="md" label={t(paid ? 'membership.fees.chipPaid' : 'membership.fees.chipPending', { year: fee.year })} />
      </View>
      <LicenceSection userId={userId} year={fee.year} paid={paid} admin />
    </View>
  );
}

const styles = StyleSheet.create({
  pane: { gap: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
