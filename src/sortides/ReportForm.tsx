import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { z } from "zod";

import { colors, fonts, radius } from "@/theme/tokens";
import { Button } from "@/ui/Button";
import { Notice } from "@/ui/Text";
import { TextField } from "@/ui/TextField";
import { ReportError, type ReportInput } from "./api";
import type { FocusPoint } from "@/events/coverFocus";
import { FocusPicker } from "@/ui/FocusPicker";
import { compressAndUpload, MAX_PHOTOS, photoUrl, pickPhotos } from "./photos";

const optionalUrl = z
  .string()
  .trim()
  .refine((v) => v === "" || /^https?:\/\/\S+$/.test(v), "sortides.errors.url");

const reportFormSchema = z.object({
  title: z.string().trim().min(1, "events.errors.titleRequired"),
  body: z.string(),
  wikilocUrl: optionalUrl,
  albumUrl: optionalUrl,
  photos: z.array(z.string()).max(MAX_PHOTOS, "sortides.maxPhotos"),
  attendeeIds: z.array(z.string()),
  guests: z.string(),
});

type ReportFormValues = z.infer<typeof reportFormSchema>;

export type AttendeeCandidate = { user_id: string; full_name: string };

type Props = {
  userId: string;
  initial: ReportInput;
  candidates: AttendeeCandidate[];
  onSubmit: (input: ReportInput) => Promise<void>;
};

export function ReportForm({ userId, initial, candidates, onSubmit }: Props) {
  const { t } = useTranslation();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, setValue, getValues, formState } =
    useForm<ReportFormValues>({
      resolver: zodResolver(reportFormSchema),
      defaultValues: {
        title: initial.title,
        body: initial.body,
        wikilocUrl: initial.wikilocUrl ?? "",
        albumUrl: initial.albumUrl ?? "",
        photos: initial.photos,
        attendeeIds: initial.attendeeIds,
        guests: initial.guests,
      },
    });
  const photos = useWatch({ control, name: "photos" });
  // The first photo heads the crònica page: its important point, tied to that photo, so removing
  // or reordering photos starts the new first one from the centre.
  const [focus, setFocus] = useState<{ path: string; point: FocusPoint | null }>({
    path: initial.photos[0] ?? "",
    point: initial.coverFocus ?? null,
  });
  const coverPhoto = photos[0] ?? null;
  const coverPoint = coverPhoto && focus.path === coverPhoto ? focus.point : null;
  const attendeeIds = useWatch({ control, name: "attendeeIds" });
  const full = photos.length >= MAX_PHOTOS;

  const addPhotos = async () => {
    setError(null);
    const uris = await pickPhotos(MAX_PHOTOS - getValues("photos").length);
    if (!uris.length) return;
    setUploading(true);
    try {
      const paths: string[] = [];
      for (const [i, uri] of uris.entries())
        paths.push(await compressAndUpload(userId, uri, i));
      setValue(
        "photos",
        [...getValues("photos"), ...paths].slice(0, MAX_PHOTOS),
        { shouldDirty: true },
      );
    } catch {
      setError("common.error");
    } finally {
      setUploading(false);
    }
  };

  const removePhoto = (p: string) =>
    setValue(
      "photos",
      getValues("photos").filter((x) => x !== p),
      { shouldDirty: true },
    );

  const toggleAttendee = (id: string) => {
    const current = getValues("attendeeIds");
    setValue(
      "attendeeIds",
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
      { shouldDirty: true },
    );
  };

  const submit = handleSubmit(async (v) => {
    setError(null);
    try {
      await onSubmit({
        title: v.title,
        body: v.body,
        wikilocUrl: v.wikilocUrl || null,
        albumUrl: v.albumUrl || null,
        photos: v.photos,
        attendeeIds: v.attendeeIds,
        guests: v.guests,
        coverFocus: v.photos[0] && focus.path === v.photos[0] ? focus.point : null,
      });
    } catch (e) {
      setError(e instanceof ReportError ? e.key : "common.error");
    }
  });

  const err = (m?: string) => (m ? t(m) : undefined);

  return (
    <View style={styles.form}>
      <Card title={t("sortides.sectionReport")}>
        <Controller
          control={control}
          name="title"
          render={({ field, fieldState }) => (
            <TextField
              label={t("events.form.title")}
              value={field.value}
              onChangeText={field.onChange}
              error={err(fieldState.error?.message)}
            />
          )}
        />
        <Controller
          control={control}
          name="body"
          render={({ field }) => (
            <TextField
              label={t("sortides.body")}
              value={field.value}
              onChangeText={field.onChange}
              multiline
              textAlignVertical="top"
              style={styles.body}
            />
          )}
        />
      </Card>
      <Card title={t("sortides.sectionLinks")}>
        <Controller
          control={control}
          name="wikilocUrl"
          render={({ field, fieldState }) => (
            <TextField
              label={t("sortides.wikilocUrl")}
              value={field.value}
              onChangeText={field.onChange}
              placeholder="https://www.wikiloc.com/…"
              autoCapitalize="none"
              keyboardType="url"
              error={err(fieldState.error?.message)}
            />
          )}
        />
        <Controller
          control={control}
          name="albumUrl"
          render={({ field, fieldState }) => (
            <TextField
              label={t("sortides.albumUrl")}
              value={field.value}
              onChangeText={field.onChange}
              placeholder="https://…"
              autoCapitalize="none"
              keyboardType="url"
              error={err(fieldState.error?.message)}
            />
          )}
        />
      </Card>
      <Card title={t("sortides.photos")}>
        <View style={styles.photos}>
          {photos.map((p, i) => (
            <View key={p} style={styles.thumbWrap}>
              <Image
                source={{ uri: photoUrl(p) }}
                style={styles.thumb}
                accessibilityLabel={t("sortides.photo", { n: i + 1 })}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("sortides.removePhoto", { n: i + 1 })}
                onPress={() => removePhoto(p)}
                style={styles.remove}
                hitSlop={8}
              >
                <Text style={styles.removeText}>×</Text>
              </Pressable>
            </View>
          ))}
        </View>
        <Button
          label={t("sortides.addPhotos")}
          variant="outline"
          onPress={addPhotos}
          disabled={full}
          loading={uploading}
        />
        {full ? <Notice>{t("sortides.maxPhotos")}</Notice> : null}
        {coverPhoto ? (
          <FocusPicker
            uri={photoUrl(coverPhoto)}
            value={coverPoint}
            onChange={(point) => setFocus({ path: coverPhoto, point })}
          />
        ) : null}
      </Card>
      <Card title={t("sortides.attendees")}>
        <Notice>
          {t(
            candidates.length
              ? "sortides.attendeesHint"
              : "sortides.noCandidates",
          )}
        </Notice>
        {candidates.map((c) => {
          const checked = attendeeIds.includes(c.user_id);
          return (
            <Pressable
              key={c.user_id}
              accessibilityRole="checkbox"
              accessibilityLabel={c.full_name}
              accessibilityState={{ checked }}
              onPress={() => toggleAttendee(c.user_id)}
              style={styles.checkRow}
            >
              <View style={[styles.box, checked && styles.boxChecked]}>
                {checked ? <Text style={styles.tick}>✓</Text> : null}
              </View>
              <Text style={styles.checkLabel}>{c.full_name}</Text>
            </Pressable>
          );
        })}
        <Controller
          control={control}
          name="guests"
          render={({ field }) => (
            <TextField
              label={t("sortides.guestsLabel")}
              value={field.value}
              onChangeText={field.onChange}
            />
          )}
        />
      </Card>

      {error ? <Notice tone="error">{t(error)}</Notice> : null}
      <Button
        label={t("common.save")}
        onPress={() => submit()}
        loading={formState.isSubmitting}
        disabled={uploading}
      />
    </View>
  );
}

function Card({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.cardTitle}>
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 20 },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.panel,
    padding: 20,
    gap: 14,
  },
  cardTitle: { fontFamily: fonts.condensed, fontSize: 24, lineHeight: 26, textTransform: 'uppercase', color: colors.ink },
  body: { minHeight: 200, paddingVertical: 12 },
  label: { fontFamily: fonts.mono, fontSize: 11, lineHeight: 16, letterSpacing: 1.5, textTransform: 'uppercase', color: colors.ink },
  photos: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  thumbWrap: { width: 120, height: 120 },
  thumb: {
    width: 120,
    height: 120,
    borderRadius: radius.media,
    backgroundColor: colors.tint,
  },
  remove: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.body,
    alignItems: "center",
    justifyContent: "center",
  },
  removeText: { color: colors.surface, fontSize: 18, lineHeight: 20 },
  checkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 44,
  },
  box: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  boxChecked: { backgroundColor: colors.primary },
  tick: { color: colors.onPrimary, fontSize: 14, lineHeight: 16 },
  checkLabel: { fontFamily: fonts.body, fontSize: 16, color: colors.body },
});
