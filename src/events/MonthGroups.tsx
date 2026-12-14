import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { useViewportWidth } from '@/public/useWide';
import { clamp, colors, fonts } from '@/theme/tokens';
import { MonoLabel } from '@/ui/MonoLabel';

import { dayParts, utcToMadridParts } from './dates';
import { EventCard } from './EventCard';
import type { EventRow } from './types';

/** Upcoming events grouped by Madrid month: serif italic "Desembre 2026" + count over a 2px rule, then rows. */
export function MonthGroups({ events, lang }: { events: EventRow[]; lang: 'ca' | 'es' }) {
  const { t } = useTranslation();
  const width = useViewportWidth();
  const groups: { key: string; label: string; items: EventRow[] }[] = [];
  for (const e of events) {
    const key = utcToMadridParts(e.starts_at).date.slice(0, 7);
    let g = groups.find((x) => x.key === key);
    if (!g) {
      const p = dayParts(e.starts_at, lang);
      g = { key, label: `${p.monthName.charAt(0).toUpperCase()}${p.monthName.slice(1)} ${p.year}`, items: [] };
      groups.push(g);
    }
    g.items.push(e);
  }
  const size = clamp(40, 4.5, 64, width);
  return (
    <View style={{ gap: 56 }}>
      {groups.map((g) => (
        <View key={g.key}>
          <View style={styles.head}>
            <Text accessibilityRole="header" aria-level={2} style={{ fontFamily: fonts.serifItalic, fontSize: size, lineHeight: size, color: colors.ink }}>
              {g.label}
            </Text>
            <MonoLabel em={0.12}>{t('events.calendar.activities', { count: g.items.length })}</MonoLabel>
          </View>
          {g.items.map((e) => (
            <EventCard key={e.id} event={e} />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 16,
    paddingTop: 24,
    paddingBottom: 16,
    borderBottomWidth: 2,
    borderBottomColor: colors.ink,
  },
});
