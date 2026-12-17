import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, space, tracking } from '@/theme/tokens';
import { Button } from '@/ui/Button';

/**
 * «‹ Anterior · 2 / 3 · Següent ›» under a paged catalogue (/material, /botiga). Always drawn,
 * buttons disabled at the ends, so a one-page list keeps the same height as a long one.
 * `page` is 0-based; `onChange` gets the new 0-based page.
 */
export function Pager({ page, pageCount, onChange }: { page: number; pageCount: number; onChange: (page: number) => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.row} accessibilityLabel={t('common.pager.label')} testID="pager">
      <Button compact pill variant="outline" label={t('common.pager.prev')} disabled={page <= 0} onPress={() => onChange(page - 1)} />
      <Text
        style={styles.status}
        accessibilityLabel={t('common.pager.statusLabel', { page: page + 1, count: pageCount })}
        accessibilityLiveRegion="polite"
      >
        {t('common.pager.status', { page: page + 1, count: pageCount })}
      </Text>
      <Button compact pill variant="outline" label={t('common.pager.next')} disabled={page >= pageCount - 1} onPress={() => onChange(page + 1)} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md, paddingTop: space.md },
  status: { minWidth: 56, textAlign: 'center', fontFamily: fonts.monoMedium, fontSize: 13, lineHeight: 18, letterSpacing: tracking(13, 0.1), color: colors.ink },
});
