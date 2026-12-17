import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { useAuth, type Profile, type Role } from '@/auth/AuthProvider';
import { FeeCardView, FeeSummary, useFee, type FeeState } from '@/membership/FeeCard';
import { LicenceSection } from '@/membership/LicenceSection';
import { MemberFormSection } from '@/membership/MemberFormSection';
import { AdminNoticeSettings } from '@/profile/AdminNoticeSettings';
import { saveOwnAvatar, useAvatarEditor } from '@/profile/AvatarPicker';
import { LanguageSetting } from '@/profile/LanguageSetting';
import { ProfileForm } from '@/profile/ProfileForm';
import { initialTab, profileTabs, type ProfileTab } from '@/profile/profileTabs';
import { ProfileTop } from '@/profile/ProfileTop';
import { PushToggle } from '@/profile/PushToggle';
import { colors, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { MonoLabel } from '@/ui/MonoLabel';
import { Screen } from '@/ui/Screen';
import { MyOrders } from '@/shop/MyOrders';
import { SubTabs } from '@/ui/SubTabs';
import { Body } from '@/ui/Text';

/** The page column: the standard 720 px of the member and admin utility pages. */
const MAX_WIDTH = 720;

export default function ProfileScreen() {
  const { profile, role } = useAuth();
  // Stripe sends the member back here with ?pagament=ok|cancel.
  const { pagament } = useLocalSearchParams<{ pagament?: string }>();
  const paymentResult = pagament === 'ok' || pagament === 'cancel' ? pagament : undefined;
  if (!profile) return null;
  // Socis load their fee once here: the summary at the top and the Quota tab show the same state.
  return role === 'member' || role === 'admin' ? (
    <WithFee userId={profile.id} paymentResult={paymentResult}>
      {(fee) => <ProfileBody profile={profile} role={role} fee={fee} paymentResult={paymentResult} />}
    </WithFee>
  ) : (
    <ProfileBody profile={profile} role={role} paymentResult={paymentResult} />
  );
}

function WithFee({ userId, paymentResult, children }: { userId: string; paymentResult?: 'ok' | 'cancel'; children: (fee: FeeState) => ReactNode }) {
  return <>{children(useFee({ userId, paymentResult }))}</>;
}

function ProfileBody({
  profile,
  role,
  fee,
  paymentResult,
}: {
  profile: Profile;
  role: Role;
  /** Only for socis. */
  fee?: FeeState;
  paymentResult?: 'ok' | 'cancel';
}) {
  const { t } = useTranslation();
  const { session, refreshProfile, signOut } = useAuth();
  const params = useLocalSearchParams<{ tab?: string }>();
  const tabs = profileTabs(role, { push: Platform.OS === 'android' || Platform.OS === 'web', fee: !fee?.noYear });
  const [chosen, setChosen] = useState<ProfileTab>(() => initialTab(tabs, params.tab, paymentResult));
  // A role change (e.g. accepted as soci) can take a tab away: fall back to the first one.
  const tab = tabs.includes(chosen) ? chosen : tabs[0];
  const avatar = useAvatarEditor({
    userId: profile.id,
    path: profile.avatar_path,
    name: profile.full_name,
    onSave: saveOwnAvatar(profile, refreshProfile),
  });
  const member = !!fee;

  return (
    <Screen maxWidth={MAX_WIDTH}>
      <ProfileTop
        name={profile.full_name}
        role={role}
        avatar={avatar}
        aside={
          fee ? (
            <FeeSummary fee={fee} />
          ) : role === 'user' ? (
            <Button label={t('nav.membership')} variant="accent" compact onPress={() => router.push('/membership')} />
          ) : null
        }
      />

      <SubTabs
        label={t('profile.tabs.label')}
        value={tab}
        onChange={(next) => {
          setChosen(next);
          // In the URL too: a reload (or coming back) lands on the same tab.
          router.setParams({ tab: next });
        }}
        tabs={tabs.map((value) => ({ value, label: t(`profile.tabs.${value}`) }))}
      />

      {tab === 'fitxa' ? (
        <>
          {member ? (
            // Name and phone live in the club's form for socis: edited here only.
            <MemberFormSection
              compact
              userId={profile.id}
              profile={profile}
              email={session?.user.email}
              onSaved={async () => {
                await refreshProfile();
              }}
            />
          ) : (
            <View style={styles.pane}>
              <MonoLabel>{t('profile.contactTitle')}</MonoLabel>
              {/* Keyed by name and phone: a save elsewhere starts it again from them. */}
              <ProfileForm key={`${profile.full_name}|${profile.phone ?? ''}`} part="contact" profile={profile} onSaved={refreshProfile} />
            </View>
          )}
          {/* Everyone keeps their own federation licence number and expiry up to date. */}
          <View style={styles.pane}>
            <MonoLabel>{t('profile.licenceTitle')}</MonoLabel>
            <ProfileForm
              key={`${profile.is_federated}|${profile.licence_number ?? ''}|${profile.licence_expires_on ?? ''}`}
              part="licence"
              profile={profile}
              onSaved={refreshProfile}
            />
          </View>
        </>
      ) : null}

      {tab === 'quota' && fee ? (
        <>
          {/* The year's licence: chosen here while the fee is unpaid, then locked. */}
          {fee.data ? <LicenceSection userId={profile.id} year={fee.data.year} paid={!!fee.data.paidOn} onChanged={fee.reload} /> : null}
          <FeeCardView fee={fee} />
        </>
      ) : null}

      {tab === 'comandes' ? <MyOrders /> : null}

      {tab === 'avisos' ? (
        <Card style={styles.card}>
          <MonoLabel>{t('profile.noticesTitle')}</MonoLabel>
          <PushToggle userId={profile.id} enabled={profile.push_enabled} onSaved={refreshProfile} />
          {role === 'admin' ? (
            <AdminNoticeSettings
              userId={profile.id}
              push={profile.admin_push_enabled}
              email={profile.admin_email_enabled}
              onSaved={refreshProfile}
            />
          ) : null}
        </Card>
      ) : null}

      {tab === 'compte' ? (
        <View style={styles.rows}>
          <Row label={t('profile.photo')}>
            <Button label={t('profile.changeAvatar')} variant="outline" compact loading={avatar.busy} onPress={() => void avatar.change()} />
            {avatar.hasPhoto ? <Button label={t('profile.removeAvatar')} variant="ghost" compact disabled={avatar.busy} onPress={() => void avatar.remove()} /> : null}
          </Row>
          <Row label={t('common.language')}>
            <LanguageSetting userId={profile.id} language={profile.language} onSaved={refreshProfile} />
          </Row>
          <Row label={t('profile.session')}>
            <Button
              label={t('nav.logout')}
              variant="outline"
              compact
              onPress={async () => {
                await signOut();
                router.replace('/');
              }}
            />
          </Row>
        </View>
      ) : null}
    </Screen>
  );
}

/** A Compte setting: its name on the left, the controls on the right (below on phones). */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.row}>
      <Body style={styles.rowLabel}>{label}</Body>
      <View style={styles.rowControls}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  pane: { gap: space.md },
  card: { backgroundColor: colors.paper },
  rows: { gap: 0 },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    paddingVertical: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  rowLabel: { fontWeight: '600' },
  rowControls: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
});
