import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import type { Profile } from '@/auth/AuthProvider';
import { supabase } from '@/lib/supabase';
import { colors, fonts } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Notice } from '@/ui/Text';
import { avatarUrl, pickImage, uploadAvatar } from './avatar';

export function AvatarPicker({ profile, onChanged }: { profile: Profile; onChanged: () => void }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  const url = avatarUrl(profile.avatar_path, version ? String(version) : undefined);
  const initials = profile.full_name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');

  const change = async () => {
    const uri = await pickImage();
    if (!uri) return;
    setBusy(true);
    setFailed(false);
    try {
      const path = await uploadAvatar(profile.id, uri);
      const { error } = await supabase.from('profiles').update({ avatar_path: path }).eq('id', profile.id);
      if (error) throw error;
      setVersion((n) => n + 1);
      onChanged();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.wrap}>
      {url ? (
        <Image source={{ uri: url }} style={styles.avatar} accessibilityLabel={profile.full_name} />
      ) : (
        <View style={[styles.avatar, styles.placeholder]}>
          <Text style={styles.initials}>{initials || '?'}</Text>
        </View>
      )}
      <Button label={t('profile.changeAvatar')} variant="outline" onPress={change} loading={busy} />
      {failed ? <Notice tone="error">{t('profile.errors.avatar')}</Notice> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 12 },
  avatar: { width: 112, height: 112, borderRadius: 56 },
  placeholder: { backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center' },
  initials: { fontFamily: fonts.heading, fontSize: 36, color: colors.primary },
});
