import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { Profile } from '@/auth/AuthProvider';
import { setLanguage } from '@/i18n';
import { supabase } from '@/lib/supabase';
import { Button } from '@/ui/Button';
import { SegmentedChoice } from '@/ui/Choice';
import { Notice } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { Toggle } from '@/ui/Toggle';
import { profileSchema, type ProfileInput } from './schema';

export function ProfileForm({ profile, onSaved }: { profile: Profile; onSaved: () => void }) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const { control, handleSubmit, formState } = useForm<ProfileInput>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: profile.full_name,
      phone: profile.phone ?? '',
      language: profile.language === 'es' ? 'es' : 'ca',
      isFederated: profile.is_federated,
      licenceNumber: profile.licence_number ?? '',
      licenceExpiresOn: profile.licence_expires_on ?? '',
    },
  });
  const isFederated = useWatch({ control, name: 'isFederated' });

  const onSubmit = handleSubmit(async (v) => {
    setStatus('idle');
    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: v.fullName,
        phone: v.phone || null,
        language: v.language,
        is_federated: v.isFederated,
        licence_number: v.isFederated ? v.licenceNumber || null : null,
        licence_expires_on: v.isFederated ? v.licenceExpiresOn || null : null,
      })
      .eq('id', profile.id);
    if (error) return setStatus('error');
    await setLanguage(v.language);
    setStatus('saved');
    onSaved();
  });

  const err = (m?: string) => (m ? t(m) : undefined);

  return (
    <View style={{ gap: 16 }}>
      <Controller
        control={control}
        name="fullName"
        render={({ field, fieldState }) => (
          <TextField label={t('auth.fullName')} value={field.value} onChangeText={field.onChange} error={err(fieldState.error?.message)} />
        )}
      />
      <Controller
        control={control}
        name="phone"
        render={({ field, fieldState }) => (
          <TextField
            label={t('profile.phone')}
            value={field.value}
            onChangeText={field.onChange}
            keyboardType="phone-pad"
            autoComplete="tel"
            error={err(fieldState.error?.message)}
          />
        )}
      />
      <Controller
        control={control}
        name="language"
        render={({ field }) => (
          <SegmentedChoice
            label={t('common.language')}
            value={field.value}
            onChange={field.onChange}
            options={[
              { value: 'ca', label: t('common.languages.ca') },
              { value: 'es', label: t('common.languages.es') },
            ]}
          />
        )}
      />
      <Controller
        control={control}
        name="isFederated"
        render={({ field }) => <Toggle label={t('profile.federated')} value={field.value} onChange={field.onChange} />}
      />
      {isFederated ? (
        <>
          <Controller
            control={control}
            name="licenceNumber"
            render={({ field }) => <TextField label={t('profile.licenceNumber')} value={field.value} onChangeText={field.onChange} />}
          />
          <Controller
            control={control}
            name="licenceExpiresOn"
            render={({ field, fieldState }) => (
              <TextField
                label={t('profile.licenceExpiresOn')}
                placeholder="2027-12-31"
                value={field.value}
                onChangeText={field.onChange}
                error={err(fieldState.error?.message)}
              />
            )}
          />
        </>
      ) : null}
      {status === 'saved' ? <Notice tone="success">{t('common.saved')}</Notice> : null}
      {status === 'error' ? <Notice tone="error">{t('common.error')}</Notice> : null}
      <Button label={t('common.save')} onPress={() => onSubmit()} loading={formState.isSubmitting} />
    </View>
  );
}
