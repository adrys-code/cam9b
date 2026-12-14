import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius } from '@/theme/tokens';
import { SegmentedChoice } from '@/ui/Choice';

import type { EventType } from './types';

export type EventKind = 'sortida' | 'esdeveniment';

const SUBTYPES: Record<EventKind, { value: EventType; labelKey: string }[]> = {
  sortida: [
    { value: 'official_outing', labelKey: 'events.form.official' },
    { value: 'private_outing', labelKey: 'events.form.private' },
  ],
  esdeveniment: [
    { value: 'meeting', labelKey: 'events.form.meeting' },
    { value: 'event', labelKey: 'events.form.other' },
  ],
};

export function kindOf(type: EventType): EventKind {
  return type === 'official_outing' || type === 'private_outing' ? 'sortida' : 'esdeveniment';
}

export function parseKind(v: unknown): EventKind | null {
  return v === 'sortida' || v === 'esdeveniment' ? v : null;
}

/**
 * Two steps: a big card "Sortida" / "Esdeveniment", then its subtypes.
 * `lockKind` (editing) hides the cards and only lets the subtype change within the same kind.
 */
export function KindChooser({
  initialKind,
  value,
  onChange,
  lockKind,
}: {
  initialKind: EventKind | null;
  value: EventType | null;
  onChange: (t: EventType | null) => void;
  lockKind?: boolean;
}) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<EventKind | null>(value ? kindOf(value) : initialKind);

  const chooseKind = (k: EventKind) => {
    setKind(k);
    if (value && kindOf(value) !== k) onChange(null);
  };

  return (
    <View style={styles.wrap}>
      {lockKind ? null : (
        <>
          <Text style={styles.question}>{t('events.form.kindQuestion')}</Text>
          <View style={styles.cards}>
            {(['sortida', 'esdeveniment'] as const).map((k) => {
              const selected = k === kind;
              const title = t(k === 'sortida' ? 'events.form.kindSortida' : 'events.form.kindEsdeveniment');
              const hint = t(k === 'sortida' ? 'events.form.kindSortidaHint' : 'events.form.kindEsdevenimentHint');
              return (
                <Pressable
                  key={k}
                  accessibilityRole="button"
                  accessibilityLabel={title}
                  accessibilityHint={hint}
                  accessibilityState={{ selected }}
                  onPress={() => chooseKind(k)}
                  style={selected ? styles.cardSelected : styles.card}
                >
                  <Text style={[styles.cardTitle, selected && styles.cardTitleSelected]}>{title}</Text>
                  <Text style={[styles.cardHint, selected && styles.cardHintSelected]}>{hint}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      )}
      {kind ? (
        <SegmentedChoice<EventType | ''>
          label={t('events.form.subtype')}
          value={value && kindOf(value) === kind ? value : ''}
          onChange={(v) => onChange(v || null)}
          options={SUBTYPES[kind].map((o) => ({ value: o.value, label: t(o.labelKey) }))}
        />
      ) : null}
    </View>
  );
}

const card = {
  flexGrow: 1,
  flexBasis: 200,
  minHeight: 96,
  padding: 16,
  gap: 4,
  borderRadius: radius.panel,
  borderWidth: 1,
  borderColor: colors.border,
  backgroundColor: colors.surface,
} as const;

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  question: { fontFamily: fonts.mono, fontSize: 11, lineHeight: 16, letterSpacing: 1.5, textTransform: 'uppercase', color: colors.ink },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card,
  cardSelected: { ...card, backgroundColor: colors.primary, borderColor: colors.primary },
  cardTitle: { fontFamily: fonts.condensed, fontSize: 26, lineHeight: 28, textTransform: 'uppercase', color: colors.ink },
  cardTitleSelected: { color: colors.onPrimary },
  cardHint: { fontFamily: fonts.body, fontSize: 14, color: colors.sub },
  cardHintSelected: { color: colors.onPrimary },
});
