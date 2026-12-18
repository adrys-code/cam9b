import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { usePendingRequest } from '@/membership/usePendingRequest';
import { sectionPhotoUrl } from '@/sections/api';
import { EditableSection } from '@/sections/EditableSection';
import { sidePhotos } from '@/sections/model';
import { buttonsFor, SectionLabel, SectionPhotos, textColor } from '@/sections/parts';
import { clamp, colors, fonts, layout, pageTop } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { ButtonLink } from '@/ui/ButtonLink';
import { PageHero } from '@/ui/PageTop';
import { Logo } from './Logo';
import { useViewportWidth, useWide } from './useWide';

/**
 * Home hero (editable section `portada/capcalera`): the shared `PageHero` (sizes from `pageTop`)
 * with the club's photo, logo, intro and CTAs. The eyebrow, title, accent and intro are editable;
 * the CTAs are not.
 */
export function Hero() {
  const { t } = useTranslation();
  const { role } = useAuth();
  const requestSent = usePendingRequest();
  const width = useViewportWidth();
  const wide = useWide();
  const gutter = clamp(layout.gutter[0], layout.gutter[1], layout.gutter[2], width);
  const logoSize = clamp(64, 9, 132, width);
  const logoTop = clamp(pageTop.heroPadTop[0], pageTop.heroPadTop[1], pageTop.heroPadTop[2], width);
  return (
    <EditableSection address="portada/capcalera">
      {(c) => {
        const [main, second] = buttonsFor(c.tone);
        const onInk = c.tone === 'ink';
        const media = <SectionPhotos c={c} style={{ maxWidth: 480, flexBasis: wide ? 420 : undefined, flexShrink: 1 }} />;
        return (
          <PageHero
            variant="home"
            nativeID="top"
            image={c.bgPhoto ? sectionPhotoUrl(c.bgPhoto.path) : null}
            focus={c.bgPhoto}
            tone={c.tone}
            title={{ line1: c.title, line2: c.accent || undefined }}
            // Wide screens: the logo sits to the right of the headline. Phones drop it: the
            // header right above already shows the logo, and a second one alone in the corner
            // pushed the text down.
            decoration={
              wide ? (
                <Logo
                  testID="hero-logo"
                  size={logoSize}
                  onDark={onInk}
                  style={{ position: 'absolute', top: logoTop, right: gutter, opacity: 0.92, transform: [{ rotate: '-8deg' }] }}
                />
              ) : undefined
            }
            eyebrow={c.label ? <SectionLabel c={c} /> : undefined}
            aside={sidePhotos(c).length > 0 ? media : undefined}
          >
            <View style={[styles.bottom, { borderTopColor: onInk ? 'rgba(236,237,228,0.45)' : colors.hairline }]}>
              {c.paragraphs.length > 0 ? (
                <View testID="hero-text" style={styles.textCol}>
                  {c.paragraphs.map((p, i) => (
                    <Text key={i} style={[styles.text, { color: textColor(c.tone) }]}>
                      {p}
                    </Text>
                  ))}
                </View>
              ) : null}
              <View style={styles.ctas}>
                <ButtonLink href="/calendari" label={t('public.ctaOutings')} variant={onInk ? 'paper' : main} />
                {role === 'member' || role === 'admin' || requestSent ? null : (
                  <Button
                    label={t('public.ctaJoin')}
                    variant={second}
                    onPress={() => router.push(role === 'anon' ? '/register?join=1' : '/membership')}
                  />
                )}
              </View>
            </View>
          </PageHero>
        );
      }}
    </EditableSection>
  );
}

const styles = StyleSheet.create({
  bottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    flexWrap: 'wrap',
    gap: 20,
    borderTopWidth: 1,
    paddingTop: 20,
  },
  // flexShrink: in the wrapping row the column otherwise keeps its 560 max and runs off a phone.
  textCol: { gap: 12, maxWidth: 560, flexShrink: 1 },
  text: { fontFamily: fonts.body, fontSize: 18, lineHeight: 27 },
  ctas: { flexDirection: 'row', gap: 12, flexWrap: 'wrap', flexShrink: 1, maxWidth: '100%' },
});
