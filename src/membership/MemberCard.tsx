import { Link, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { colors, fonts, radius, space, tracking } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { Chip } from '@/ui/Chip';

import type { MemberWithFee } from './fees';

const AVATAR = 76;
const BAND = 56;

/**
 * One member in the admin grid, like a "people you may know" card: a short band (mustard for
 * admins, ink for members), the round photo centred over it, the name, a muted role line, the
 * year's fee as a chip and a pill "Veure perfil". The whole card links to the member's page,
 * where the contact details and the actions live.
 */
export function MemberCard({
  member: m,
  year,
  narrow = false,
}: {
  member: MemberWithFee;
  year: number | undefined;
  /** Cards under ~200 px (two columns on phones): the fee chip drops "Quota" to stay on one line. */
  narrow?: boolean;
}) {
  const { t } = useTranslation();
  const isAdmin = m.role === 'admin';
  const paid = !!m.fee_paid_on;
  const name = m.full_name || m.email;
  const subtitle = [t(isAdmin ? 'admin.roleAdmin' : 'admin.roleMember'), m.is_federated ? t('admin.federated') : null].filter(Boolean).join(' · ');
  const href = `/admin/members/${m.id}` as Href;

  return (
    <Link href={href} asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={t('admin.viewProfileOf', { name })} style={cardStyle}>
        <View style={[styles.band, { backgroundColor: isAdmin ? colors.mustard : colors.ink }]} />
        <View style={styles.avatar}>
          <Avatar path={m.avatar_path} name={m.full_name} email={m.email} size={AVATAR} ring={colors.surface} testID={`member-avatar-photo-${m.id}`} />
        </View>
        <View style={styles.body}>
          <Text style={styles.name} numberOfLines={2}>
            {name}
          </Text>
          <Text testID={`member-subtitle-${m.id}`} style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </Text>
          {year !== undefined ? (
            <View style={styles.chip}>
              <Chip
                testID={`fee-chip-${m.id}`}
                label={t(`admin.${paid ? 'feeChipPaid' : 'feeChipPending'}${narrow ? 'Short' : ''}`, { year })}
                kind={paid ? 'success' : 'mustard'}
              />
            </View>
          ) : null}
        </View>
        <View style={styles.footer}>
          <Text style={styles.pill}>{t('admin.viewProfile')}</Text>
        </View>
      </Pressable>
    </Link>
  );
}

// Link asChild passes one style object to its child (docs/DESIGN.md).
const cardStyle: ViewStyle = {
  flex: 1,
  backgroundColor: colors.surface,
  borderColor: colors.hairline,
  borderWidth: 1,
  borderRadius: radius.card,
  overflow: 'hidden',
  alignItems: 'stretch',
};

const styles = StyleSheet.create({
  band: { height: BAND },
  avatar: { alignItems: 'center', marginTop: -AVATAR / 2 },
  body: { alignItems: 'center', paddingHorizontal: space.sm, paddingTop: space.sm, gap: space.xs },
  name: { fontFamily: fonts.bodySemiBold, fontSize: 16, lineHeight: 21, color: colors.ink, textAlign: 'center' },
  subtitle: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted, textAlign: 'center' },
  chip: { marginTop: space.xs, alignItems: 'center' },
  // Pushed to the bottom so the buttons line up across a row of cards.
  footer: { marginTop: 'auto', padding: space.md, paddingTop: space.md },
  pill: {
    textAlign: 'center',
    fontFamily: fonts.monoMedium,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: tracking(12, 0.12),
    textTransform: 'uppercase',
    color: colors.ink,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radius.pill,
    paddingVertical: space.sm,
    overflow: 'hidden',
  },
});
