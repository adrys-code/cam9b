import { useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AdminTabs } from '@/admin/AdminTabs';
import { MemberEditForm } from '@/admin/MemberEditForm';
import { useAuth } from '@/auth/AuthProvider';
import { useNowYear } from '@/events/useNowYear';
import { getMember, setMemberAvatar, setRole, type AdminMember } from '@/membership/adminMember';
import { MembershipError, removeMember, setAdmin } from '@/membership/api';
import { FeeStatus } from '@/membership/FeeStatus';
import { setFee } from '@/membership/fees';
import { useLoader } from '@/lib/useLoader';
import { AvatarEditor } from '@/profile/AvatarPicker';
import { colors, radius, space } from '@/theme/tokens';
import { BackLink } from '@/ui/BackLink';
import { Button } from '@/ui/Button';
import { confirm } from '@/ui/confirm';
import { MonoLabel } from '@/ui/MonoLabel';
import { Screen } from '@/ui/Screen';
import { Body, Notice, Title } from '@/ui/Text';

type Loaded = { member: AdminMember | null } | { errorKey: string };

/** `?year=2027` from the list keeps its chosen fee year; otherwise the current one. */
function parseYear(raw: string | undefined): number | undefined {
  return raw && /^\d{4}$/.test(raw) ? Number(raw) : undefined;
}

/**
 * Admin page for one member (/admin/members/<id>): photo, contact, the year's fee (mark / unmark),
 * admin and membership actions, and the edit form (profile fields + role).
 */
export default function AdminMemberScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ id: string; year?: string }>();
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
  const [errorKey, setErrorKey] = useState<string | null>(null);
  // Shown here, not in the form: a role change remounts the form (see its key).
  const [saved, setSaved] = useState(false);

  const member = data && 'member' in data ? data.member : undefined;
  const isSelf = !!member && member.id === profile?.id;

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

  const licence = member
    ? member.is_federated && member.licence_expires_on
      ? `${t('admin.federated')} · ${t('admin.member.licenceUntil', { date: member.licence_expires_on })}`
      : t(member.is_federated ? 'admin.federated' : 'admin.notFederated')
    : '';

  return (
    <Screen maxWidth={720}>
      <AdminTabs />
      <BackLink href="/admin/members" label={t('admin.membersTitle')} tone="paper" />
      {data && 'errorKey' in data ? <Notice tone="error">{t(data.errorKey)}</Notice> : null}
      {data && 'member' in data && data.member === null ? <Notice tone="error">{t('admin.errors.memberNotFound')}</Notice> : null}
      {!data ? <Notice>{t('common.loading')}</Notice> : null}
      {member ? (
        <>
          <View style={styles.header}>
            <AvatarEditor
              userId={member.id}
              path={member.avatar_path}
              name={member.full_name}
              email={member.email}
              removable
              testID="member-photo"
              onSave={async (path) => {
                await setMemberAvatar(member.id, path);
                reload();
                if (isSelf) await refreshProfile();
              }}
            />
            <Title style={styles.center}>{member.full_name || '—'}</Title>
            <MonoLabel tone="muted" style={styles.center}>
              {t(`profile.roles.${member.role}`)}
            </MonoLabel>
          </View>
          <View style={styles.facts}>
            <MonoLabel tone="muted">{t('auth.email')}</MonoLabel>
            <Body>{member.email}</Body>
            <Notice>{t('admin.member.emailReadOnly')}</Notice>
            <MonoLabel tone="muted">{t('profile.phone')}</MonoLabel>
            <Body>{member.phone ?? '—'}</Body>
            <MonoLabel tone="muted">{t('admin.member.licence')}</MonoLabel>
            <Body>{licence}</Body>
          </View>
          {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
          {year !== undefined && member.role !== 'user' ? (
            <View style={styles.panel}>
              <FeeStatus
                year={year}
                paidOn={member.fee_paid_on}
                note={member.fee_note}
                onMark={(v) => run(() => setFee(member.id, year, true, v))}
                onUnmark={() => run(() => setFee(member.id, year, false))}
              />
            </View>
          ) : null}
          {member.role === 'user' ? (
            <View style={styles.actions}>
              <Button
                label={t('admin.people.makeMember')}
                variant="outline"
                onPress={async () => {
                  if (await confirm(t('admin.people.confirm.member', { name: member.full_name || member.email }))) {
                    await run(() => setRole(member.id, 'member'));
                  }
                }}
              />
            </View>
          ) : null}
          {member.role !== 'user' ? (
            <View style={styles.actions}>
              <Button
                label={t(member.role === 'admin' ? 'admin.removeAdmin' : 'admin.makeAdmin')}
                variant="outline"
                onPress={() => run(() => setAdmin(member.id, member.role !== 'admin'))}
              />
              {!isSelf ? (
                <Button
                  label={t('admin.remove')}
                  variant="danger"
                  onPress={async () => {
                    if (await confirm(t('admin.confirmRemove', { name: member.full_name }))) {
                      await run(() => removeMember(member.id));
                    }
                  }}
                />
              ) : null}
            </View>
          ) : null}
          <MonoLabel tone="muted">{t('admin.member.editTitle')}</MonoLabel>
          {/* Keyed by role too: the admin buttons above change it, and the form must not save a stale role. */}
          <MemberEditForm
            key={`${member.id}:${member.role}`}
            member={member}
            onSaved={async () => {
              await run(async () => undefined);
              setSaved(true);
            }}
          />
          {saved ? <Notice tone="success">{t('common.saved')}</Notice> : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: space.sm },
  center: { textAlign: 'center' },
  facts: { gap: space.xs },
  actions: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  panel: { borderColor: colors.border, borderWidth: 1, borderRadius: radius.panel, padding: space.md, backgroundColor: colors.surface },
});
