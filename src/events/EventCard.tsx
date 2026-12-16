import { Link, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View, type ViewStyle } from 'react-native';

import { useViewportWidth } from '@/public/useWide';
import { clamp, colors, fonts } from '@/theme/tokens';
import { Chip } from '@/ui/Chip';
import { MonoLabel } from '@/ui/MonoLabel';

import { dayParts, formatEventDate } from './dates';
import { chipKindFor, outingMeta, placeOf } from './presentation';
import { useNowYear } from './useNowYear';
import type { EventRow } from './types';

type Variant = 'list' | 'home' | 'compact';

/**
 * One event as a list row (docs/DESIGN.md "list rows"): big day numeral | kind chip, serif title,
 * mono meta | arrow. Links to the event page. `past` renders it lighter.
 * `href` overrides the target (e.g. a past event's crònica).
 */
export function EventCard({ event, past = false, variant = 'list', href }: { event: EventRow; past?: boolean; variant?: Variant; href?: string }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'es' ? 'es' : 'ca';
  const nowYear = useNowYear();
  const width = useViewportWidth();
  const d = dayParts(event.starts_at, lang);
  const place = placeOf(event);
  const meta = [formatEventDate(event.starts_at, event.ends_at, lang, nowYear), place, outingMeta(event)].filter(Boolean).join(' · ');
  const kindLabel = t(`events.types.${event.type}`);
  const daySize = variant === 'home' ? 64 : variant === 'compact' ? 52 : 60;
  const titleSize = variant === 'compact' ? clamp(24, 2.4, 32, width) : clamp(26, 2.6, 38, width);
  const narrow = width < 560;
  // Same rule as the event page: a meeting is always for members.
  const membersOnly = event.type === 'meeting' || !event.is_public;
  const membersChip = membersOnly ? <Chip label={t('events.page.forMembers')} kind="outline" /> : null;

  const row: ViewStyle = {
    flexDirection: 'row',
    alignItems: 'center',
    gap: clamp(16, 3, 40, width),
    paddingVertical: variant === 'home' ? 26 : 22,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.ink,
    opacity: past ? 0.55 : 1,
  };

  return (
    <Link href={(href ?? `/events/${event.id}`) as Href} asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={event.title} style={row}>
        <View style={{ width: narrow ? 64 : variant === 'home' ? 150 : 110, gap: 4 }}>
          <Text style={{ fontFamily: fonts.display, fontSize: narrow ? daySize * 0.8 : daySize, lineHeight: Math.round(daySize * 0.9), color: colors.ink }}>
            {d.day}
          </Text>
          <MonoLabel size={11} em={0.12}>
            {variant === 'list' ? d.weekday : `${d.month} · ${d.weekday}`}
          </MonoLabel>
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: variant === 'list' ? 10 : 8 }}>
          {variant === 'list' ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <Chip label={kindLabel} kind={chipKindFor(event.type)} />
              {membersChip}
            </View>
          ) : membersChip ? (
            <View style={{ flexDirection: 'row' }}>{membersChip}</View>
          ) : null}
          <Text style={{ fontFamily: fonts.serif, fontSize: titleSize, lineHeight: Math.round(titleSize * 1.08), color: colors.ink }} numberOfLines={3}>
            {event.title}
          </Text>
          <MonoLabel size={11} em={0.1} tone={variant === 'home' ? 'ink' : 'muted'}>
            {meta}
          </MonoLabel>
        </View>
        {variant === 'list' && !narrow ? (
          <View style={{ width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 20, color: colors.ink }} aria-hidden>
              →
            </Text>
          </View>
        ) : null}
        {variant === 'home' && !narrow ? <Chip label={kindLabel} kind="outline" size="md" /> : null}
        {variant === 'compact' && !narrow ? <Chip label={kindLabel} kind={chipKindFor(event.type)} /> : null}
      </Pressable>
    </Link>
  );
}
