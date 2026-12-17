import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/auth/AuthProvider';
import { FeeCard } from '@/membership/FeeCard';
import { MemberFormSection } from '@/membership/MemberFormSection';
import { AdminNoticeSettings } from '@/profile/AdminNoticeSettings';
import { AvatarPicker } from '@/profile/AvatarPicker';
import { ProfileForm } from '@/profile/ProfileForm';
import { PushToggle } from '@/profile/PushToggle';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Title } from '@/ui/Text';

export default function ProfileScreen() {
  const { t } = useTranslation();
  const { profile, role, session, refreshProfile, signOut } = useAuth();
  // Stripe sends the member back here with ?pagament=ok|cancel.
  const { pagament } = useLocalSearchParams<{ pagament?: string }>();
  const paymentResult = pagament === 'ok' || pagament === 'cancel' ? pagament : undefined;
  // Saving the form can change what the fee costs (licence): the fee card loads again.
  const [formSaves, setFormSaves] = useState(0);
  if (!profile) return null;
  return (
    <Screen>
      <Title>{t('profile.title')}</Title>
      <AvatarPicker profile={profile} onChanged={refreshProfile} />
      {/* Socis keep the club's form (ID, address, licence...) up to date here; nothing else waits for it. */}
      {role === 'member' || role === 'admin' ? <FeeCard key={formSaves} userId={profile.id} paymentResult={paymentResult} /> : null}
      {role === 'member' || role === 'admin' ? (
        <MemberFormSection
          userId={profile.id}
          profile={profile}
          email={session?.user.email}
          onSaved={async () => {
            setFormSaves((n) => n + 1);
            await refreshProfile();
          }}
        />
      ) : null}
      {/* Keyed by name and phone: saving the club's form changes both, so the form starts again from them. */}
      <ProfileForm
        key={`${profile.full_name}|${profile.phone ?? ''}`}
        profile={profile}
        onSaved={refreshProfile}
        role={role === 'anon' ? 'user' : role}
      />
      <PushToggle userId={profile.id} enabled={profile.push_enabled} onSaved={refreshProfile} />
      {role === 'admin' ? (
        <AdminNoticeSettings
          userId={profile.id}
          push={profile.admin_push_enabled}
          email={profile.admin_email_enabled}
          onSaved={refreshProfile}
        />
      ) : null}
      {role === 'user' ? <Button label={t('nav.membership')} variant="accent" onPress={() => router.push('/membership')} /> : null}
      {role === 'admin' ? <Button label={t('nav.admin')} variant="outline" onPress={() => router.push('/admin')} /> : null}
      <Button
        label={t('nav.logout')}
        variant="ghost"
        onPress={async () => {
          await signOut();
          router.replace('/');
        }}
      />
    </Screen>
  );
}
