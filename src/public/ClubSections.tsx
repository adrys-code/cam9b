import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { contentPositionOf } from '@/events/coverFocus';
import { sectionPhotoUrl } from '@/sections/api';
import { EditableSection } from '@/sections/EditableSection';
import type { Background, SectionPhoto, Tone } from '@/sections/model';
import { SectionBand, SectionHeadline, SectionLabel, SectionParagraphs, textColor } from '@/sections/parts';
import { colors, fonts, radius } from '@/theme/tokens';
import { Chip } from '@/ui/Chip';
import { Cell, Grid } from '@/ui/Section';
import { ROCK_PHOTOS, SITE_PHOTOS } from './sitePhotos';

/**
 * The club's own story on the home and Qui som (from the club's 2025 project): the three
 * sections, what we do in the neighbourhood, the history and how the club is run. Each block is
 * an editable section: the heading and photos are edited, the lists come from the translations.
 */

type Card = { title: string; text: string; tags?: string[] };
type Fact = { big: string; sub: string };
type Step = { when: string; h: string; p: string };
type Item = { h: string; p: string };

const mutedOn = (tone: Tone) => (tone === 'ink' ? colors.mutedOnPrimary : colors.sub);

function Photo({ photo, alt, square, testID }: { photo: SectionPhoto; alt: string; square?: boolean; testID?: string }) {
  return (
    <View testID={testID} style={[styles.photo, square ? styles.square : null]}>
      <Image
        source={{ uri: sectionPhotoUrl(photo.path) }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition={contentPositionOf(photo)}
        accessibilityLabel={alt}
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}

/** A row of square photos (site paths), under a section's cards or list. */
export function PhotoStrip({ paths, alt, testID }: { paths: readonly string[]; alt: string; testID?: string }) {
  return (
    <View testID={testID}>
    <Grid gap={12} rowGap={12} style={{ marginTop: 24 }}>
      {paths.map((path) => (
        <Cell key={path} basis={180}>
          <Photo photo={{ path, x: 50, y: 50 }} alt={alt} square testID="strip-photo" />
        </Cell>
      ))}
    </Grid>
    </View>
  );
}

/** Cards with a photo (the section's photos, in order), a title, a line and optional tags. */
function Cards({ cards, photos, tone }: { cards: Card[]; photos: SectionPhoto[]; tone: Tone }) {
  return (
    <Grid gap={24} rowGap={32}>
      {cards.map((card, i) => (
        <Cell key={card.title} basis={260} style={{ gap: 10 }} testID="club-card">
          {photos[i] ? <Photo photo={photos[i]} alt={card.title} /> : null}
          <Text accessibilityRole="header" aria-level={3} style={{ ...styles.cardTitle, color: textColor(tone) }}>
            {card.title}
          </Text>
          <Text style={{ ...styles.body, color: mutedOn(tone) }}>{card.text}</Text>
          {card.tags?.length ? (
            <View style={styles.tags}>
              {card.tags.map((tag) => (
                <Chip key={tag} label={tag} kind={tone === 'ink' ? 'outlineLight' : 'outline'} />
              ))}
            </View>
          ) : null}
        </Cell>
      ))}
    </Grid>
  );
}

/** Three big figures under the home's «Qui som» text: since the 80s, 3 sections, 1 bulder. */
export function ClubFacts({ tone }: { tone: Tone }) {
  const { t } = useTranslation();
  const facts = t('public.facts', { returnObjects: true }) as Fact[];
  const line = tone === 'ink' ? colors.hairlineOnInk : colors.hairline;
  return (
    <View testID="club-facts">
    <Grid gap={0} rowGap={0} style={{ borderTopWidth: 1, borderTopColor: line, marginTop: 8 }}>
      {facts.map((f) => (
        <Cell key={f.big} basis={220} style={{ paddingVertical: 22, paddingRight: 20, borderBottomWidth: 1, borderBottomColor: line }}>
          <Text style={{ ...styles.big, color: textColor(tone) }}>{f.big}</Text>
          <Text style={{ ...styles.body, color: mutedOn(tone) }}>{f.sub}</Text>
        </Cell>
      ))}
    </Grid>
    </View>
  );
}

/** Label + headline of a club section, and the gap under it. */
function Head({ c }: { c: Parameters<typeof SectionLabel>[0]['c'] }) {
  return (
    <View style={{ gap: 14, marginBottom: 40 }}>
      <SectionLabel c={c} />
      <SectionHeadline c={c} />
    </View>
  );
}

/** Home «Què fem» (`portada/seccions`): Escalada, Alpinisme and Senderisme. */
export function SectionsShowcase({ above }: { above?: Background }) {
  const { t } = useTranslation();
  const cards = t('public.sections', { returnObjects: true }) as Card[];
  return (
    <EditableSection address="portada/seccions">
      {(c) => (
        <SectionBand c={c} id="seccions" padded="section" rule above={above}>
          <Head c={c} />
          <Cards cards={cards} photos={c.photos} tone={c.tone} />
          <View style={{ marginTop: 28 }}>
            <SectionParagraphs c={c} style={styles.note} />
          </View>
        </SectionBand>
      )}
    </EditableSection>
  );
}

/** Home «Al barri» (`portada/barri`): Rocobloc, the bulder, the neighbourhood parties, and a strip of bulder photos. */
export function NeighbourhoodSection() {
  const { t } = useTranslation();
  const cards = t('public.barri', { returnObjects: true }) as Card[];
  return (
    <EditableSection address="portada/barri">
      {(c) => (
        <SectionBand c={c} id="barri" padded="section">
          <Head c={c} />
          <Cards cards={cards} photos={c.photos} tone={c.tone} />
          <PhotoStrip paths={SITE_PHOTOS.barriStrip} alt={t('public.barriStripAlt')} testID="barri-strip" />
        </SectionBand>
      )}
    </EditableSection>
  );
}

/** Qui som «Història» (`qui-som/historia`): six steps since the 80s, then the section's photos. */
export function HistorySection({ above }: { above?: Background }) {
  const { t } = useTranslation();
  const steps = t('aboutPage.history', { returnObjects: true }) as Step[];
  return (
    <EditableSection address="qui-som/historia">
      {(c) => {
        const line = c.tone === 'ink' ? colors.hairlineOnInk : colors.hairline;
        return (
          <SectionBand c={c} padded="section" rule above={above}>
            <Head c={c} />
            <View testID="history-steps">
              {steps.map((s, i) => (
                <Grid key={s.when} gap={20} rowGap={6} style={{ paddingVertical: 20, borderTopWidth: 1, borderTopColor: line }}>
                  <Cell basis={220} style={{ flexGrow: 0, flexShrink: 0 }}>
                    <Text style={{ ...styles.when, color: i === steps.length - 1 ? colors.mustardText : textColor(c.tone) }}>{s.when}</Text>
                  </Cell>
                  <Cell basis={280} style={{ gap: 4 }}>
                    <Text accessibilityRole="header" aria-level={3} style={{ ...styles.stepTitle, color: textColor(c.tone) }}>
                      {s.h}
                    </Text>
                    <Text style={{ ...styles.body, color: mutedOn(c.tone) }}>{s.p}</Text>
                  </Cell>
                </Grid>
              ))}
            </View>
            {c.photos.length > 0 ? (
              <Grid gap={12} rowGap={12} style={{ marginTop: 32 }}>
                {c.photos.map((p) => (
                  <Cell key={p.path} basis={240}>
                    <Photo photo={p} alt={t('aboutPage.historyPhotoAlt')} testID="history-photo" />
                  </Cell>
                ))}
              </Grid>
            ) : null}
          </SectionBand>
        );
      }}
    </EditableSection>
  );
}

/** Qui som «Com funcionem» (`qui-som/funcionem`): democracy, participation, self-management; the assembly and the Gestora. */
export function HowWeWork() {
  const { t } = useTranslation();
  const values = t('aboutPage.values', { returnObjects: true }) as Item[];
  const org = t('aboutPage.org', { returnObjects: true }) as Item[];
  return (
    <EditableSection address="qui-som/funcionem">
      {(c) => {
        const onInk = c.tone === 'ink';
        return (
          <SectionBand c={c} padded="section">
            <Head c={c} />
            <Grid gap={28} rowGap={24}>
              {values.map((v) => (
                <Cell key={v.h} basis={240} style={{ gap: 6 }}>
                  <Text accessibilityRole="header" aria-level={3} style={{ ...styles.value, color: onInk ? colors.mustard : colors.mustardText }}>
                    {v.h}
                  </Text>
                  <Text style={{ ...styles.body, color: mutedOn(c.tone) }}>{v.p}</Text>
                </Cell>
              ))}
            </Grid>
            <Grid gap={16} rowGap={16} style={{ marginTop: 40 }}>
              {org.map((o) => (
                <Cell key={o.h} basis={280} style={{ ...styles.box, borderColor: onInk ? colors.hairlineOnInk : colors.hairline }}>
                  <Text accessibilityRole="header" aria-level={3} style={{ ...styles.cardTitle, color: textColor(c.tone) }}>
                    {o.h}
                  </Text>
                  <Text style={{ ...styles.body, color: mutedOn(c.tone) }}>{o.p}</Text>
                </Cell>
              ))}
            </Grid>
          </SectionBand>
        );
      }}
    </EditableSection>
  );
}

/** Qui som «Què fem»: the strip of rock-climbing photos under the list. */
export function RockStrip() {
  const { t } = useTranslation();
  return <PhotoStrip paths={ROCK_PHOTOS} alt={t('aboutPage.rockAlt')} testID="rock-strip" />;
}


const styles = StyleSheet.create({
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.media, overflow: 'hidden', backgroundColor: colors.placeholder },
  square: { aspectRatio: 1 },
  cardTitle: { fontFamily: fonts.condensed, fontSize: 24, lineHeight: 26, textTransform: 'uppercase', marginTop: 6 },
  stepTitle: { fontFamily: fonts.condensed, fontSize: 19, lineHeight: 22, textTransform: 'uppercase' },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 25 },
  note: { fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: colors.sub },
  big: { fontFamily: fonts.display, fontSize: 40, lineHeight: 44, textTransform: 'uppercase' },
  when: { fontFamily: fonts.display, fontSize: 28, lineHeight: 30, textTransform: 'uppercase' },
  value: { fontFamily: fonts.serifItalic, fontSize: 38, lineHeight: 40 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  box: { borderWidth: 1, borderRadius: radius.panel, padding: 22, gap: 6 },
});
