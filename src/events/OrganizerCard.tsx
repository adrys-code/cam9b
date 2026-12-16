import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { colors, fonts } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { AsideSection } from '@/ui/Detail';
import { MonoLabel } from '@/ui/MonoLabel';

/** "Organitza": who created the event, with their photo (or initials), at the top of the aside. */
export function OrganizerCard({ name, avatarPath }: { name: string; avatarPath: string | null }) {
  const { t } = useTranslation();
  return (
    <AsideSection>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar path={avatarPath} name={name} size={44} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <MonoLabel size={11} em={0.12} tone="muted">
            {t('events.page.organizer')}
          </MonoLabel>
          <Text style={{ fontFamily: fonts.bodySemiBold, fontSize: 17, lineHeight: 22, color: colors.ink }} numberOfLines={2}>
            {name}
          </Text>
        </View>
      </View>
    </AsideSection>
  );
}
