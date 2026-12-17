import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { pickImage } from '@/profile/avatar';
import { colors } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { SegmentedChoice } from '@/ui/Choice';
import { DateField } from '@/ui/DateField';
import { MonoLabel } from '@/ui/MonoLabel';
import { FocusPicker } from '@/ui/FocusPicker';
import { Body, Notice } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { TimeField } from '@/ui/TimeField';

import { EventError } from './api';
import type { FocusPoint } from './coverFocus';
import { EventPhoto } from './EventPhoto';
import { GearPicker } from './GearPicker';
import { KindChooser, type EventKind } from './KindChooser';
import { PlaceFormField } from './PlaceFormField';
import { KEEP_PHOTO, pickEventPhoto, type PhotoChange } from './photo';
import { placeFieldsFor } from './places';
import { DIFFICULTIES, DISCIPLINES, eventSchema, type EventFormValues } from './schema';
import { TrackField } from './TrackField';
import { isOuting, type EventType } from './types';

type Discipline = (typeof DISCIPLINES)[number];

const EMPTY: Omit<EventFormValues, 'type'> = {
  title: '',
  description: '',
  date: '',
  time: '',
  endDate: '',
  endTime: '',
  location: '',
  destination: '',
  meetingPoint: '',
  gear: '',
  difficulty: '',
  discipline: '',
  isPublic: false,
  whatsappUrl: '',
  distanceKm: '',
  elevationGainM: '',
  durationText: '',
  levelNotes: '',
  itinerary: [],
  priceMember: '',
  priceGuest: '',
  transport: '',
  guide: '',
  locationLat: null,
  locationLng: null,
  meetingLat: null,
  meetingLng: null,
  destinationLat: null,
  destinationLng: null,
  trackUrls: [],
  tracks: [],
};

export function EventForm({
  initial,
  initialKind = null,
  initialCoverUrl = null,
  initialFocus = null,
  initialPhotoUrl = null,
  onSubmit,
}: {
  /** Present when editing: skips the kind cards. */
  initial?: EventFormValues;
  /** From `/events/new?kind=…`: preselects the first step. */
  initialKind?: EventKind | null;
  initialCoverUrl?: string | null;
  /** The saved cover's important point, if it was set on that cover. */
  initialFocus?: FocusPoint | null;
  /** The saved body photo (a signed URL), if the event has one. */
  initialPhotoUrl?: string | null;
  /**
   * `focus`: the cover's important point (null = the centre), for the new cover if one was picked.
   * `photo`: keep the saved body photo, put a newly picked one, or remove it.
   */
  onSubmit: (values: EventFormValues, coverUri: string | null, focus: FocusPoint | null, photo: PhotoChange) => Promise<void>;
}) {
  const { t } = useTranslation();
  const editing = !!initial;
  const [type, setType] = useState<EventType | null>(initial?.type ?? null);
  const [coverUri, setCoverUri] = useState<string | null>(null);
  const [focus, setFocus] = useState<FocusPoint | null>(initialFocus);
  const [photo, setPhoto] = useState<PhotoChange>(KEEP_PHOTO);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const { control, handleSubmit, setValue, getValues, formState } = useForm<EventFormValues>({
    resolver: zodResolver(eventSchema),
    defaultValues: initial ?? { ...EMPTY, type: 'event' },
  });
  const steps = useFieldArray({ control, name: 'itinerary' });

  const chooseType = (next: EventType | null) => {
    setType(next);
    if (!next) return;
    setValue('type', next);
    // Outing-only fields are hidden for meetings/events: never let a hidden value block the submit.
    if (!isOuting(next)) {
      setValue('whatsappUrl', '');
      setValue('trackUrls', []);
      setValue('tracks', []);
      setValue('distanceKm', '');
      setValue('elevationGainM', '');
      setValue('itinerary', []);
    }
  };

  const submit = handleSubmit(async (v) => {
    setErrorKey(null);
    try {
      await onSubmit(v, coverUri, focus, photo);
    } catch (e) {
      setErrorKey(e instanceof EventError ? e.key : 'common.error');
    }
  });

  const err = (m?: string) => (m ? t(m) : undefined);
  const startDate = useWatch({ control, name: 'date' });
  const preview = coverUri ?? initialCoverUrl;
  const photoPreview = photo.kind === 'set' ? photo.uri : photo.kind === 'remove' ? null : initialPhotoUrl;
  const outing = type ? isOuting(type) : false;

  type TextKey = Exclude<keyof EventFormValues, 'type' | 'discipline' | 'isPublic' | 'itinerary' | `${string}Lat` | `${string}Lng` | `track${string}`>;
  const text = (name: TextKey, labelKey: string, extra?: object) => (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <TextField
          label={t(labelKey)}
          value={field.value ?? ''}
          onChangeText={field.onChange}
          onBlur={field.onBlur}
          error={err(fieldState.error?.message)}
          {...extra}
        />
      )}
    />
  );

  // Date/time pickers. The end date can't be before the start; a start after the end clears the end.
  const picker = (name: 'date' | 'time' | 'endDate' | 'endTime', labelKey: string) => (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const props = { label: t(labelKey), value: field.value ?? '', error: err(fieldState.error?.message) };
        if (name === 'time' || name === 'endTime') return <TimeField {...props} onChange={field.onChange} clearable={name === 'endTime'} />;
        return (
          <DateField
            {...props}
            min={name === 'endDate' ? startDate || undefined : undefined}
            clearable={name === 'endDate'}
            onChange={(v) => {
              field.onChange(v);
              const end = getValues('endDate');
              if (name === 'date' && end && v > end) setValue('endDate', '');
            }}
          />
        );
      }}
    />
  );

  return (
    <View style={styles.form}>
      <KindChooser initialKind={initialKind} value={type} onChange={chooseType} lockKind={editing} />
      {/* Right under the type, as pills like it. Every new event starts members-only; a private
          outing is always members-only, so it has no choice. */}
      {type && type !== 'private_outing' ? (
        <Controller
          control={control}
          name="isPublic"
          render={({ field }) => (
            <View style={styles.visibility}>
              <SegmentedChoice<'members' | 'all'>
                label={t('events.form.visibility')}
                value={field.value ? 'all' : 'members'}
                onChange={(v) => field.onChange(v === 'all')}
                options={[
                  { value: 'members', label: t('events.form.visibilityMembers') },
                  { value: 'all', label: t('events.form.visibilityAll') },
                ]}
              />
              <Body style={styles.help}>{t(field.value ? 'events.form.visibilityAllHint' : 'events.form.visibilityMembersHint')}</Body>
            </View>
          )}
        />
      ) : null}
      {type ? (
        <>
          {text('title', 'events.form.title')}
          <View style={styles.cover}>
            {/* The whole photo with its important point; the site's crops keep that point in view. */}
            {preview ? <FocusPicker uri={preview} value={focus} onChange={setFocus} /> : null}
            <Button
              label={t(preview ? 'events.form.changeCover' : 'events.form.pickCover')}
              variant="outline"
              onPress={async () => {
                const uri = await pickImage();
                if (uri) {
                  setCoverUri(uri);
                  // A new photo: its point starts from the centre.
                  setFocus(null);
                }
              }}
            />
          </View>
          {text('description', 'events.form.description', { multiline: true, numberOfLines: 5, style: styles.multiline })}
          {/* The body photo: on the page, right under the description. */}
          <View style={styles.photo}>
            <MonoLabel size={11}>{t('events.form.photo')}</MonoLabel>
            <Body style={styles.help}>{t('events.form.photoHint')}</Body>
            {photoPreview ? <EventPhoto uri={photoPreview} alt={t('events.form.photoPreview')} testID="event-photo-preview" /> : null}
            <View style={styles.photoButtons}>
              <Button
                label={t(photoPreview ? 'events.form.changePhoto' : 'events.form.pickPhoto')}
                variant="outline"
                compact
                onPress={async () => {
                  const uri = await pickEventPhoto();
                  if (uri) setPhoto({ kind: 'set', uri });
                }}
              />
              {photoPreview ? (
                <Button
                  label={t('events.form.removePhoto')}
                  variant="outline"
                  compact
                  // Removing a photo picked in this visit (nothing saved) just goes back to none.
                  onPress={() => setPhoto(initialPhotoUrl ? { kind: 'remove' } : KEEP_PHOTO)}
                />
              ) : null}
            </View>
          </View>
          {picker('date', 'events.form.date')}
          {picker('time', 'events.form.time')}
          {picker('endDate', 'events.form.endDate')}
          {picker('endTime', 'events.form.endTime')}
          {placeFieldsFor(type).map((p) => (
            <PlaceFormField key={p.name} control={control} name={p.name} label={p.label} hint={p.hint} />
          ))}
          {outing ? (
            <>
              <TrackField control={control} />
              <Controller
                control={control}
                name="gear"
                render={({ field }) => <GearPicker label={t('events.form.gear')} value={field.value} onChange={field.onChange} />}
              />
              <Controller
                control={control}
                name="difficulty"
                render={({ field }) => (
                  <SegmentedChoice<string>
                    label={t('events.form.difficulty')}
                    value={field.value}
                    onChange={(v) => field.onChange(v === field.value ? '' : v)}
                    options={DIFFICULTIES.map((d) => ({ value: d, label: t(`events.difficulty.${d}`) }))}
                  />
                )}
              />
              <Controller
                control={control}
                name="discipline"
                render={({ field }) => (
                  <SegmentedChoice<Discipline | ''>
                    label={t('events.form.discipline')}
                    value={field.value ?? ''}
                    onChange={field.onChange}
                    options={DISCIPLINES.map((d) => ({ value: d, label: t(`events.form.disciplines.${d}`) }))}
                  />
                )}
              />
              <View style={styles.details}>
                <MonoLabel em={0.16}>{t('events.form.detailsTitle')}</MonoLabel>
                {text('distanceKm', 'events.form.distance', { keyboardType: 'decimal-pad', placeholder: '12,5' })}
                {text('elevationGainM', 'events.form.elevation', { keyboardType: 'number-pad', placeholder: '900' })}
                {text('durationText', 'events.form.duration', { placeholder: t('events.form.durationHint') })}
                {text('levelNotes', 'events.form.levelNotes', { placeholder: t('events.form.levelNotesHint') })}
                <View style={styles.steps}>
                  <MonoLabel size={11}>{t('events.form.itinerary')}</MonoLabel>
                  {steps.fields.map((f, i) => (
                    <View key={f.id} style={styles.step}>
                      <View style={styles.stepTime}>
                        <Controller
                          control={control}
                          name={`itinerary.${i}.time`}
                          render={({ field }) => (
                            <TextField
                              label={t('events.form.itineraryTime', { n: i + 1 })}
                              placeholder="07:00"
                              value={field.value}
                              onChangeText={field.onChange}
                              onBlur={field.onBlur}
                            />
                          )}
                        />
                      </View>
                      <View style={styles.stepText}>
                        <Controller
                          control={control}
                          name={`itinerary.${i}.text`}
                          render={({ field, fieldState }) => (
                            <TextField
                              label={t('events.form.itineraryText', { n: i + 1 })}
                              value={field.value}
                              onChangeText={field.onChange}
                              onBlur={field.onBlur}
                              error={err(fieldState.error?.message)}
                            />
                          )}
                        />
                      </View>
                      <Button
                        label="×"
                        accessibilityLabel={t('events.form.removeStep', { n: i + 1 })}
                        variant="outline"
                        compact
                        style={styles.stepRemove}
                        onPress={() => steps.remove(i)}
                      />
                    </View>
                  ))}
                  <Button label={t('events.form.addStep')} variant="outline" compact style={styles.addStep} onPress={() => steps.append({ time: '', text: '' })} />
                </View>
                {text('priceMember', 'events.form.priceMember', { placeholder: t('events.form.priceHint') })}
                {text('priceGuest', 'events.form.priceGuest', { placeholder: t('events.form.priceHint') })}
                {text('transport', 'events.form.transport', { placeholder: t('events.form.transportHint') })}
                {text('guide', 'events.form.guide')}
              </View>
              {text('whatsappUrl', 'events.form.whatsapp', { placeholder: 'https://chat.whatsapp.com/…', autoCapitalize: 'none', keyboardType: 'url' })}
              <Body style={styles.help}>{t('events.form.whatsappHelp')}</Body>
            </>
          ) : null}
          {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
          <Button
            label={t(editing ? 'events.form.save' : 'events.form.publish')}
            onPress={() => submit()}
            loading={formState.isSubmitting}
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 16 },
  cover: { gap: 8 },
  photo: { gap: 8 },
  photoButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  multiline: { minHeight: 120, paddingTop: 12, textAlignVertical: 'top' },
  help: { fontSize: 14, color: colors.sub },
  visibility: { gap: 8 },
  details: { gap: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.ink },
  steps: { gap: 12 },
  step: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 8 },
  stepTime: { flexBasis: 96, flexGrow: 0 },
  stepText: { flexBasis: 200, flexGrow: 1, minWidth: 0 },
  stepRemove: { minHeight: 50 },
  addStep: { alignSelf: 'flex-start' },
});
