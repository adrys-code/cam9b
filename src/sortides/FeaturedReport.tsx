import { Link, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Image } from 'expo-image';
import { Pressable, Text, View } from 'react-native';

import { contentPositionOf } from '@/events/coverFocus';

import { shortDate } from '@/events/dates';
import { useNowYear } from '@/events/useNowYear';
import { useViewportWidth } from '@/public/useWide';
import { clamp, colors, fonts, radius } from '@/theme/tokens';
import { MonoLabel } from '@/ui/MonoLabel';
import type { ReportSummary } from './api';
import { reportHref } from './routes';

/** The latest crònica, large: photo spanning two thirds and a text panel, inside a 1px ink frame. */
export function FeaturedReport({ report }: { report: ReportSummary }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'es' ? 'es' : 'ca';
  const nowYear = useNowYear();
  const width = useViewportWidth();
  const pad = clamp(24, 3, 40, width);
  const titleSize = clamp(34, 3.4, 52, width);
  const activity = report.discipline ? t(`events.page.disciplines.${report.discipline}`, { defaultValue: report.discipline }) : t(`events.types.${report.type}`);
  const box = { flexDirection: 'row', flexWrap: 'wrap', borderWidth: 1, borderColor: colors.ink, borderRadius: radius.media, overflow: 'hidden', marginBottom: clamp(24, 3, 40, width) } as const;
  return (
    <Link href={reportHref(report.eventId, report.type) as Href} asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={report.title} style={box}>
        <View style={{ flexGrow: 2, flexShrink: 1, flexBasis: 840, minHeight: clamp(320, 46, 560, width), backgroundColor: colors.placeholder }}>
          {report.cover ? (
            <Image source={{ uri: report.cover }} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} contentFit="cover" contentPosition={contentPositionOf(report.coverFocus)} accessibilityIgnoresInvertColors />
          ) : null}
        </View>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 420, padding: pad, gap: 32, justifyContent: 'space-between', borderLeftWidth: 1, borderColor: colors.ink }}>
          <View style={{ gap: 16 }}>
            <MonoLabel size={11} tone="mustard">{`${t('sortides.latest')} · ${shortDate(report.startsAt, lang, nowYear)}`}</MonoLabel>
            <Text style={{ fontFamily: fonts.serif, fontSize: titleSize, lineHeight: Math.round(titleSize * 1.02), color: colors.ink }}>{report.title}</Text>
            {report.excerpt ? <Text style={{ fontFamily: fonts.body, fontSize: 17, lineHeight: 26, color: colors.ink }}>{report.excerpt}</Text> : null}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16 }}>
            <MonoLabel size={11} em={0.12}>
              {activity}
            </MonoLabel>
            <View style={{ width: 52, height: 52, borderRadius: 26, borderWidth: 1, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 20, color: colors.ink }} aria-hidden>
                →
              </Text>
            </View>
          </View>
        </View>
      </Pressable>
    </Link>
  );
}
