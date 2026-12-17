import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius } from '@/theme/tokens';
import { toLang, type Lang } from '@/ui/dateFormat';
import { Body } from '@/ui/Text';

import type { ShopSettings } from './api';
import { STEPS, stepsDone, type Order } from './orders';

/** "17/12/2026, 10:42" in Madrid time. */
export function madridDateTime(iso: string, lang: Lang): string {
  return new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'ca-ES', {
    timeZone: 'Europe/Madrid',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

/** "3 de des. 2026" in Madrid time. */
export function madridDay(iso: string, lang: Lang): string {
  return new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'ca-ES', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
}

/** The four steps of an order: done ones ✓ on ink, the next one on mustard, each with its note. */
export function OrderSteps({ order, settings }: { order: Order; settings: ShopSettings }) {
  const { t, i18n } = useTranslation();
  const lang = toLang(i18n.language);
  const done = stepsDone(order.status);
  const notes: Record<(typeof STEPS)[number], string> = {
    paid: order.paidAt ? t('shop.order.paidOn', { date: madridDateTime(order.paidAt, lang) }) : '',
    ordered: t('shop.order.orderedText', { lead: settings.leadTime[lang] }),
    ready: t('shop.order.readyText', { place: settings.pickupPlace, hours: settings.pickupHours[lang].toLowerCase() }),
    picked_up: t('shop.order.pickedText'),
  };
  return (
    <View testID="order-steps" style={styles.list} accessibilityRole="list">
      {STEPS.map((s, i) => {
        const state = i < done ? 'ok' : i === done ? 'now' : 'todo';
        return (
          <View key={s} style={styles.step} accessibilityLabel={`${t(`shop.status.${s}`)}${state === 'ok' ? ' ✓' : ''}`}>
            <View style={state === 'ok' ? styles.dotOk : state === 'now' ? styles.dotNow : styles.dot}>
              <Text style={state === 'ok' ? styles.dotTextOk : styles.dotText}>{state === 'ok' ? '✓' : String(i + 1)}</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Body style={{ fontFamily: fonts.bodySemiBold }}>{t(`shop.status.${s}`)}</Body>
              {notes[s] ? <Body style={styles.sub}>{notes[s]}</Body> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const dot = { width: 36, height: 36, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' } as const;

const styles = StyleSheet.create({
  list: { marginVertical: 28 },
  step: { flexDirection: 'row', gap: 14, paddingVertical: 16, borderTopWidth: 1, borderTopColor: colors.hairline },
  dot,
  dotOk: { ...dot, backgroundColor: colors.ink },
  dotNow: { ...dot, backgroundColor: colors.mustard, borderColor: colors.mustard },
  dotText: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.ink },
  dotTextOk: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.paper },
  sub: { color: colors.sub },
});
