import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import type { Profile } from '@/auth/AuthProvider';
import { supabase } from '@/lib/supabase';
import { colors, fonts } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Notice } from '@/ui/Text';
import { avatarUrl, pickImage, removeAvatar, uploadAvatar } from './avatar';
import { initialsFor } from './avatarUrl';

type EditorProps = {
  /** Whose folder in the `avatars` bucket the photo goes to. */
  userId: string;
  path: string | null;
  name: string;
  email?: string | null;
  /** Stores the new path on the profile (null = photo removed). */
  onSave: (path: string | null) => Promise<void>;
  /** Shows "remove photo" when there is one. */
  removable?: boolean;
  testID?: string;
};

/**
 * The photo's state and actions (pick + upload, remove), for pages that draw their own controls
 * (the profile's top strip and its Compte tab share one).
 */
export function useAvatarEditor({ userId, path, name, email, onSave }: Omit<EditorProps, 'removable' | 'testID'>) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  const url = avatarUrl(path, version ? String(version) : undefined);
  const initials = initialsFor(name, email);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setFailed(false);
    try {
      await fn();
      setVersion((n) => n + 1);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const change = async () => {
    const uri = await pickImage();
    if (!uri) return;
    await run(async () => onSave(await uploadAvatar(userId, uri)));
  };
  const remove = () =>
    run(async () => {
      // Clear the profile first: a failed delete then only leaves an orphan file, never a broken photo.
      await onSave(null);
      if (path) await removeAvatar(path);
    });

  return { url, initials, busy, failed, change, remove, hasPhoto: !!path };
}

/** Big round photo with change (and optionally remove) for any user's avatar. */
export function AvatarEditor({ userId, path, name, email, onSave, removable = false, testID }: EditorProps) {
  const { t } = useTranslation();
  const { url, initials, busy, failed, change, remove } = useAvatarEditor({ userId, path, name, email, onSave });

  return (
    <View style={styles.wrap}>
      {url ? (
        <Image testID={testID} source={{ uri: url }} style={styles.avatar} accessibilityLabel={name} />
      ) : (
        <View style={[styles.avatar, styles.placeholder]}>
          <Text style={styles.initials}>{initials || '?'}</Text>
        </View>
      )}
      <View style={styles.actions}>
        <Button label={t('profile.changeAvatar')} variant="outline" onPress={change} loading={busy} />
        {removable && path ? <Button label={t('profile.removeAvatar')} variant="ghost" onPress={remove} disabled={busy} /> : null}
      </View>
      {failed ? <Notice tone="error">{t('profile.errors.avatar')}</Notice> : null}
    </View>
  );
}

/** Saves the signed-in member's own photo path on their profile. */
export function saveOwnAvatar(profile: Profile, onChanged: () => void) {
  return async (path: string | null) => {
    const { error } = await supabase.from('profiles').update({ avatar_path: path }).eq('id', profile.id);
    if (error) throw error;
    onChanged();
  };
}

/** The signed-in member's own photo on their profile page. */
export function AvatarPicker({ profile, onChanged }: { profile: Profile; onChanged: () => void }) {
  return <AvatarEditor userId={profile.id} path={profile.avatar_path} name={profile.full_name} onSave={saveOwnAvatar(profile, onChanged)} />;
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 12 },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' },
  avatar: { width: 112, height: 112, borderRadius: 56 },
  placeholder: { backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center' },
  initials: { fontFamily: fonts.display, fontSize: 40, color: colors.ink },
});
