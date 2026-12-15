import { usePathname } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { useViewportWidth, useWide } from '@/public/useWide';
import { clamp, colors, fonts, layout } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { MonoLabel } from '@/ui/MonoLabel';
import { useSectionEditing } from './editContext';

/**
 * The admin's mustard bar above a page with editable sections: "Editar la pàgina" / "Sortir del
 * mode edició". Rendered once by the root layout (`EditingFrame`), above the site header on every
 * page (the home page included, whose header lives in its scroll view), and only for admins on
 * pages that have editable sections: nothing at all for anyone else.
 */
export function EditBar() {
  const { t } = useTranslation();
  const { canEdit, editing, setEditing, hasSections } = useSectionEditing();
  const path = usePathname();
  const width = useViewportWidth();
  const wide = useWide(600);
  if (!canEdit || !hasSections(path)) return null;
  const gutter = clamp(layout.gutter[0], layout.gutter[1], layout.gutter[2], width);
  return (
    <View testID="section-edit-bar" style={styles.bar}>
      <View style={[styles.inner, { paddingHorizontal: gutter }]}>
        <MonoLabel size={12}>{t('sections.bar.label')}</MonoLabel>
        {wide ? <Text style={styles.text}>{t(editing ? 'sections.bar.editing' : 'sections.bar.viewing')}</Text> : null}
        <Button
          compact
          variant="primary"
          label={t(editing ? 'sections.bar.exit' : 'sections.bar.enter')}
          onPress={() => setEditing(!editing)}
          style={styles.button}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: colors.mustard, borderBottomWidth: 1, borderBottomColor: colors.ink },
  inner: { width: '100%', maxWidth: layout.maxWidth, alignSelf: 'center', paddingVertical: 6, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 16 },
  text: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.ink, flexShrink: 1 },
  button: { marginLeft: 'auto', minHeight: 44 },
});
