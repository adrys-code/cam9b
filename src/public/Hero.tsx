import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Image, StyleSheet, Text, View } from "react-native";

import { useAuth } from "@/auth/AuthProvider";
import { colors, fonts } from "@/theme/tokens";
import { Button } from "@/ui/Button";
import { ContourLines } from "./ContourLines";
import { PublicHeader } from "./PublicHeader";
import { Section } from "./Section";
import { useWide } from "./useWide";

export function Hero({ onOutings }: { onOutings: () => void }) {
  const { t } = useTranslation();
  const { role } = useAuth();
  const wide = useWide();
  return (
    <Section style={styles.band}>
      <ContourLines />
      <PublicHeader />
      <View
        style={[
          styles.row,
          {
            flexDirection: wide ? "row" : "column-reverse",
            paddingTop: wide ? 80 : 40,
            paddingBottom: wide ? 104 : 56,
          },
        ]}
      >
        <View style={styles.body}>
          <Text style={styles.eyebrow}>{t("public.eyebrow")}</Text>
          <Text
            accessibilityRole="header"
            aria-level={1}
            style={[
              styles.title,
              { fontSize: wide ? 80 : 44, lineHeight: wide ? 84 : 48 },
            ]}
          >
            {t("public.heroTitle")}
          </Text>
          <Text style={styles.text}>{t("public.heroText")}</Text>
          <View style={styles.ctas}>
            <Button
              label={t("public.ctaOutings")}
              variant="accent"
              onPress={onOutings}
            />
            <Button
              label={t("public.ctaJoin")}
              variant="outlineLight"
              onPress={() =>
                router.push(role === "anon" ? "/register" : "/membership")
              }
            />
          </View>
        </View>
        <View
          style={[
            styles.logoFrame,
            wide ? styles.logoFrameWide : styles.logoFrameNarrow,
          ]}
        >
          <Image
            testID="hero-logo"
            source={require("../../assets/logo.png")}
            style={styles.logo}
            aria-hidden
          />
        </View>
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  band: { backgroundColor: colors.primary, overflow: "hidden" },
  row: { gap: 40, alignItems: "center", justifyContent: "space-between" },
  body: { gap: 20, maxWidth: 860, flexShrink: 1, alignSelf: "stretch" },
  logoFrame: {
    backgroundColor: colors.onPrimary,
    borderRadius: 9999,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  logoFrameWide: { width: 320, height: 320, padding: 36 },
  logoFrameNarrow: {
    width: 132,
    height: 132,
    padding: 16,
    alignSelf: "flex-start",
  },
  logo: { width: "100%", height: "100%", resizeMode: "contain" },
  eyebrow: {
    fontFamily: fonts.headingMedium,
    fontSize: 15,
    letterSpacing: 1.5,
    textTransform: "uppercase",
    color: colors.mutedOnPrimary,
  },
  title: { fontFamily: fonts.heading, color: colors.onPrimary },
  text: {
    fontFamily: fonts.body,
    fontSize: 20,
    lineHeight: 32,
    color: colors.mutedOnPrimary,
    maxWidth: 600,
  },
  ctas: { flexDirection: "row", gap: 12, flexWrap: "wrap", marginTop: 12 },
});
