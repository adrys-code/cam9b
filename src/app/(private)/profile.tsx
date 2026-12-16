import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/auth/AuthProvider';
import { AdminNoticeSettings } from '@/profile/AdminNoticeSettings';
import { AvatarPicker } from '@/profile/AvatarPicker';
import { ProfileForm } from '@/profile/ProfileForm';
import { PushToggle } from '@/profile/PushToggle';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Title } from '@/ui/Text';

export default function ProfileScreen() {
  const { t } = useTranslation();
  const { profile, role, refreshProfile, signOut } = useAuth();
  if (!profile) return null;
  return (
    <Screen>
      <Title>{t('profile.title')}</Title>
      <AvatarPicker profile={profile} onChanged={refreshProfile} />
      <ProfileForm profile={profile} onSaved={refreshProfile} role={role === 'anon' ? 'user' : role} />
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
