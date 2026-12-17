import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Notice, Title } from '@/ui/Text';

import { GearStepper, RemoveLineButton } from './GearParts';
import type { GearItem } from './types';

export type PanelLine = { item: GearItem; qty: number; free: number };

type Props = {
  lines: PanelLine[];
  total: number;
  busy: boolean;
  errorKey: string | null;
  onStep: (id: string, delta: number) => void;
  onReserve: () => void;
  /** Inside the phone sheet: no frame (the sheet is the frame). */
  bare?: boolean;
};

/**
 * «La teva reserva»: the picked items, each with a − N + stepper, one «Reservar N peces» button
 * and a short note. No dates here: they live in the filters (one place to change them).
 */
export function BookingPanel({ lines, total, busy, errorKey, onStep, onReserve, bare = false }: Props) {
  const { t } = useTranslation();
  return (
    <View style={bare ? styles.bare : styles.panel} accessibilityLabel={t('material.booking.title')} testID="booking-panel">
      <Title aria-level={2} style={styles.title}>
        {t('material.booking.title')}
      </Title>
      {lines.length === 0 ? (
        <Text style={styles.empty}>{t('material.booking.empty')}</Text>
      ) : (
        <View>
          {lines.map(({ item, qty, free }) => (
            <View key={item.id} style={styles.line}>
              <Text style={styles.name}>{item.name}</Text>
              <GearStepper name={item.name} value={qty} max={free} onStep={(d) => onStep(item.id, d)} compact />
              <RemoveLineButton name={item.name} onPress={() => onStep(item.id, -qty)} />
            </View>
          ))}
        </View>
      )}
      {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
      <Button
        variant="accent"
        label={total > 0 ? t('material.booking.reserveN', { count: total }) : t('material.booking.reserve')}
        disabled={total === 0}
        loading={busy}
        onPress={onReserve}
      />
      <Text style={styles.note}>{t('material.booking.note')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    gap: space.md,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radius.panel,
    backgroundColor: colors.surface,
  },
  bare: { gap: space.md },
  title: { fontSize: 24, lineHeight: 26 },
  empty: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.muted },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  name: { flex: 1, minWidth: 0, fontFamily: fonts.body, fontSize: 15, lineHeight: 20, color: colors.ink },
  note: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted },
});
