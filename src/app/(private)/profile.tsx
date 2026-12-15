import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/auth/AuthProvider';
import { MyFeeStatus } from '@/membership/MyFeeStatus';
import { AvatarPicker } from '@/profile/AvatarPicker';
import { ProfileForm } from '@/profile/ProfileForm';
import { PushToggle } from '@/profile/PushToggle';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Body, Title } from '@/ui/Text';

export default function ProfileScreen() {
  const { t } = useTranslation();
  const { profile, role, refreshProfile, signOut } = useAuth();
  if (!profile) return null;
  return (
    <Screen>
      <Title>{t('profile.title')}</Title>
      <Body>{t(`profile.roles.${role === 'anon' ? 'user' : role}`)}</Body>
      {role === 'member' || role === 'admin' ? <MyFeeStatus userId={profile.id} /> : null}
      <AvatarPicker profile={profile} onChanged={refreshProfile} />
      <ProfileForm profile={profile} onSaved={refreshProfile} />
      <PushToggle userId={profile.id} enabled={profile.push_enabled} onSaved={refreshProfile} />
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
