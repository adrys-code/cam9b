import { useTranslation } from 'react-i18next';
import { Image, Modal, Pressable, StyleSheet } from 'react-native';

import { space } from '@/theme/tokens';

/** A photo shown big over a dark backdrop; a tap anywhere (or Back/Escape) closes it. `uri` null = closed. */
export function PhotoLightbox({ uri, onClose }: { uri: string | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Modal visible={uri !== null} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('sortides.close')}>
        {uri ? (
          <Image testID="photo-lightbox-image" source={{ uri }} style={styles.big} resizeMode="contain" accessibilityIgnoresInvertColors />
        ) : null}
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(22,41,31,0.92)', alignItems: 'center', justifyContent: 'center', padding: space.md },
  big: { width: '100%', height: '100%' },
});
