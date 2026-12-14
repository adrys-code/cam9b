import { zodResolver } from '@hookform/resolvers/zod';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { pickImage } from '@/profile/avatar';
import { colors, radius } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { SegmentedChoice } from '@/ui/Choice';
import { DateField } from '@/ui/DateField';
import { Body, Notice } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { TimeField } from '@/ui/TimeField';
import { Toggle } from '@/ui/Toggle';

import { EventError } from './api';
import { KindChooser, type EventKind } from './KindChooser';
import { DIFFICULTIES, DISCIPLINES, eventSchema, type EventFormValues } from './schema';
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
  maxPlaces: undefined,
  discipline: '',
  isPublic: false,
  whatsappUrl: '',
};

export function EventForm({
  initial,
  initialKind = null,
  initialCoverUrl = null,
  onSubmit,
}: {
  /** Present when editing: skips the kind cards. */
  initial?: EventFormValues;
  /** From `/events/new?kind=…`: preselects the first step. */
  initialKind?: EventKind | null;
  initialCoverUrl?: string | null;
  onSubmit: (values: EventFormValues, coverUri: string | null) => Promise<void>;
}) {
  const { t } = useTranslation();
  const editing = !!initial;
  const [type, setType] = useState<EventType | null>(initial?.type ?? null);
  const [coverUri, setCoverUri] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const { control, handleSubmit, setValue, getValues, formState } = useForm<EventFormValues>({
    resolver: zodResolver(eventSchema),
    defaultValues: initial ?? { ...EMPTY, type: 'event' },
  });

  const chooseType = (next: EventType | null) => {
    setType(next);
    if (!next) return;
    setValue('type', next);
    // Outing-only fields are hidden for meetings/events: never let a hidden value block the submit.
    if (!isOuting(next)) {
      setValue('whatsappUrl', '');
      setValue('maxPlaces', undefined);
    }
  };

  const submit = handleSubmit(async (v) => {
    setErrorKey(null);
    try {
      await onSubmit(v, coverUri);
    } catch (e) {
      setErrorKey(e instanceof EventError ? e.key : 'common.error');
    }
  });

  const err = (m?: string) => (m ? t(m) : undefined);
  const startDate = useWatch({ control, name: 'date' });
  const preview = coverUri ?? initialCoverUrl;
  const outing = type ? isOuting(type) : false;

  const text = (name: Exclude<keyof EventFormValues, 'type' | 'maxPlaces' | 'discipline' | 'isPublic'>, labelKey: string, extra?: object) => (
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
      {type ? (
        <>
          {text('title', 'events.form.title')}
          <View style={styles.cover}>
            {preview ? (
              <Image source={{ uri: preview }} style={styles.coverImage} contentFit="cover" accessibilityLabel={t('events.form.cover')} />
            ) : null}
            <Button
              label={t(preview ? 'events.form.changeCover' : 'events.form.pickCover')}
              variant="outline"
              onPress={async () => {
                const uri = await pickImage();
                if (uri) setCoverUri(uri);
              }}
            />
          </View>
          {text('description', 'events.form.description', { multiline: true, numberOfLines: 5, style: styles.multiline })}
          {picker('date', 'events.form.date')}
          {picker('time', 'events.form.time')}
          {picker('endDate', 'events.form.endDate')}
          {picker('endTime', 'events.form.endTime')}
          {text('location', 'events.form.location')}
          {outing ? (
            <>
              {text('destination', 'events.form.destination')}
              {text('meetingPoint', 'events.form.meetingPoint')}
              {text('gear', 'events.form.gear', { multiline: true })}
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
                name="maxPlaces"
                render={({ field, fieldState }) => (
                  <TextField
                    label={t('events.form.maxPlaces')}
                    placeholder={t('events.form.maxPlacesHint')}
                    keyboardType="number-pad"
                    value={field.value === undefined ? '' : String(field.value)}
                    onChangeText={(s) => {
                      const digits = s.replace(/\D/g, '');
                      field.onChange(digits ? Number(digits) : undefined);
                    }}
                    error={err(fieldState.error?.message)}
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
              {text('whatsappUrl', 'events.form.whatsapp', { placeholder: 'https://chat.whatsapp.com/…', autoCapitalize: 'none', keyboardType: 'url' })}
              <Body style={styles.help}>{t('events.form.whatsappHelp')}</Body>
            </>
          ) : (
            <Controller
              control={control}
              name="isPublic"
              render={({ field }) => (
                <View>
                  <Toggle label={t('events.form.isPublic')} value={field.value} onChange={field.onChange} />
                  <Body style={styles.help}>{t('events.form.isPublicHint')}</Body>
                </View>
              )}
            />
          )}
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
  coverImage: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius.md, backgroundColor: colors.border },
  multiline: { minHeight: 120, paddingTop: 12, textAlignVertical: 'top' },
  help: { fontSize: 14, color: colors.sub },
});
