import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Role } from '@/auth/AuthProvider';
import { colors, fonts, space } from '@/theme/tokens';
import { Chip } from '@/ui/Chip';
import { Notice, Title } from '@/ui/Text';

import type { useAvatarEditor } from './AvatarPicker';

type AvatarState = ReturnType<typeof useAvatarEditor>;

const SIZE = 64;

/**
 * The profile's top strip: the photo (tap it, or its pencil, to change it), the name as the page
 * title, the role chips and, on the right (below on phones), what needs doing now: the fee summary
 * for socis, «Fer-me soci» for everyone else.
 */
export function ProfileTop({ name, role, avatar, aside }: { name: string; role: Role; avatar: AvatarState; aside?: ReactNode }) {
  const { t } = useTranslation();
  const chips = role === 'admin' ? (['member', 'admin'] as const) : role === 'member' ? (['member'] as const) : (['user'] as const);
  return (
    <View style={styles.wrap}>
      <View style={styles.who}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('profile.changeAvatar')}
          onPress={() => void avatar.change()}
          disabled={avatar.busy}
          testID="profile-avatar"
          style={styles.avatarButton}
        >
          {avatar.url ? (
            <Image source={{ uri: avatar.url }} style={styles.avatar} accessibilityIgnoresInvertColors />
          ) : (
            <View style={styles.placeholder}>
              <Text style={styles.initials}>{avatar.initials || '?'}</Text>
            </View>
          )}
          <View style={styles.pencil}>
            {avatar.busy ? <ActivityIndicator size="small" color={colors.ink} /> : <Text style={styles.pencilText}>✎</Text>}
          </View>
        </Pressable>
        <View style={styles.text}>
          <Title aria-level={1} style={styles.name}>
            {name}
          </Title>
          <View style={styles.chips}>
            {chips.map((c) => (
              <Chip key={c} kind={c === 'admin' ? 'outline' : 'ink'} label={t(`profile.chips.${c}`)} />
            ))}
          </View>
        </View>
      </View>
      {aside ? <View style={styles.aside}>{aside}</View> : null}
      {avatar.failed ? <Notice tone="error">{t('profile.errors.avatar')}</Notice> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.md, flexShrink: 1 },
  avatarButton: { width: SIZE, height: SIZE },
  avatar: { width: SIZE, height: SIZE, borderRadius: SIZE / 2 },
  placeholder: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  initials: { fontFamily: fonts.display, fontSize: 26, color: colors.paper, textTransform: 'uppercase' },
  pencil: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.mustard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pencilText: { fontSize: 13, lineHeight: 16, color: colors.ink },
  text: { gap: space.xs, flexShrink: 1 },
  name: { fontSize: 32, lineHeight: 32 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  aside: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
});
