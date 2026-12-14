import { useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions, type ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useWide } from '@/public/useWide';
import { colors, fonts, radius } from '@/theme/tokens';

import { fieldError, fieldInput, fieldInputError, fieldLabel } from './TextField';

type Anchor = { x: number; y: number; width: number; height: number };

const EDGE = 12;
const GAP = 6;

/**
 * Open/close state of a picker plus the trigger's on-screen rect. On wide web the panel is a popover
 * anchored under the field (measured when it opens, never during render); elsewhere a bottom sheet.
 */
export function usePicker() {
  const wide = useWide();
  const triggerRef = useRef<ComponentRef<typeof View>>(null);
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<Anchor | null>(null);

  const show = () => {
    const node = triggerRef.current;
    if (Platform.OS === 'web' && wide && node) {
      node.measureInWindow((x, y, width, height) => {
        setAnchor({ x, y, width, height });
        setOpen(true);
      });
      return;
    }
    setAnchor(null);
    setOpen(true);
  };

  const hide = () => {
    setOpen(false);
    // Give the keyboard focus back to the field it came from, once the modal (and its focus trap) is gone.
    if (Platform.OS === 'web') {
      setTimeout(() => (triggerRef.current as unknown as { focus?: () => void } | null)?.focus?.(), 0);
    }
  };

  return { triggerRef, open, anchor: wide ? anchor : null, show, hide };
}

/** Field look (mono label, paper-raised box) that opens a picker instead of taking text. */
export function PickerTrigger({
  triggerRef,
  label,
  display,
  placeholder,
  error,
  glyph,
  onPress,
}: {
  triggerRef: Ref<ComponentRef<typeof View>>;
  label: string;
  display: string;
  placeholder: string;
  error?: string;
  glyph: string;
  onPress: () => void;
}) {
  return (
    <View style={styles.wrap}>
      <Text style={fieldLabel}>{label}</Text>
      <Pressable
        ref={triggerRef}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: display || placeholder }}
        onPress={onPress}
        style={(state) => {
          const hovered = (state as { hovered?: boolean }).hovered;
          return StyleSheet.flatten([styles.box, hovered && styles.boxHover, !!error && fieldInputError]);
        }}
      >
        <Text style={[styles.value, !display && styles.placeholder]} numberOfLines={1}>
          {display || placeholder}
        </Text>
        <Text style={styles.glyph} aria-hidden>
          {glyph}
        </Text>
      </Pressable>
      {error ? (
        <Text style={fieldError} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/** Popover under the anchor (wide web) or bottom sheet (phones, native). Escape / backdrop close it. */
export function PickerPopover({
  open,
  anchor,
  onClose,
  width = 340,
  estimatedHeight = 440,
  children,
}: {
  open: boolean;
  anchor: Anchor | null;
  onClose: () => void;
  width?: number;
  estimatedHeight?: number;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const win = useWindowDimensions();

  let panel: ViewStyle;
  if (anchor) {
    // As wide as the field (up to 400), never narrower than `width`.
    const w = Math.max(width, Math.min(anchor.width, 400));
    const left = Math.max(EDGE, Math.min(anchor.x, win.width - w - EDGE));
    const below = win.height - (anchor.y + anchor.height);
    // Not enough room under the field and more above it: open upwards.
    const up = below < estimatedHeight + GAP && anchor.y > below;
    panel = up
      ? { ...styles.popover, width: w, left, bottom: win.height - anchor.y + GAP }
      : { ...styles.popover, width: w, left, top: anchor.y + anchor.height + GAP };
  } else {
    panel = styles.sheet;
  }

  return (
    <Modal visible={open} transparent animationType="none" onRequestClose={onClose}>
      <View style={styles.layer}>
        <Pressable
          accessibilityLabel={t('common.picker.close')}
          onPress={onClose}
          style={StyleSheet.flatten([StyleSheet.absoluteFill, !anchor && styles.scrim])}
        />
        <View style={panel} accessibilityViewIsModal>
          {children}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  box: { ...fieldInput, flexDirection: 'row', alignItems: 'center', gap: 8 },
  boxHover: { backgroundColor: colors.paper },
  value: { flex: 1, fontFamily: fonts.body, fontSize: 16, color: colors.ink },
  placeholder: { color: colors.muted },
  glyph: { fontFamily: fonts.mono, fontSize: 14, color: colors.ink },
  layer: { flex: 1, justifyContent: 'flex-end' },
  scrim: { backgroundColor: colors.scrim },
  popover: {
    position: 'absolute',
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radius.panel,
    padding: 16,
  },
  sheet: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: colors.paper,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.ink,
    // Rises from the bottom edge: only the top corners round.
    borderTopLeftRadius: radius.panel,
    borderTopRightRadius: radius.panel,
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 28,
  },
});
