import { Controller, useWatch, type Control } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { SegmentedChoice } from '@/ui/Choice';
import { DateField } from '@/ui/DateField';
import { MonoLabel } from '@/ui/MonoLabel';
import { Body } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { Toggle } from '@/ui/Toggle';
import type { ProfileInput } from './schema';

/**
 * The profile fields a member edits about themselves (name, phone, language, federation and
 * licence). Shared by the member's own form and the admin's member page.
 */
export function ProfileFields({
  control,
  federatedLabel,
  roleLabel,
}: {
  control: Control<ProfileInput>;
  federatedLabel?: string;
  /** The member's own form: their role, read-only, under the language (admins change it elsewhere). */
  roleLabel?: string;
}) {
  const { t } = useTranslation();

  return (
    <>
      <ContactFields control={control} />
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
      {roleLabel ? (
        <View testID="profile-role" style={{ gap: 8 }}>
          <MonoLabel size={11} tone="muted">
            {t('profile.role')}
          </MonoLabel>
          <Body>{roleLabel}</Body>
        </View>
      ) : null}
      <LicenceFields control={control} federatedLabel={federatedLabel} />
    </>
  );
}

/** Federated or not, and if so the licence number and its expiry date. */
export function LicenceFields({ control, federatedLabel }: { control: Control<ProfileInput>; federatedLabel?: string }) {
  const { t } = useTranslation();
  const isFederated = useWatch({ control, name: 'isFederated' });
  const err = (m?: string) => (m ? t(m) : undefined);
  return (
    <>
      <Controller
        control={control}
        name="isFederated"
        render={({ field }) => (
          <Toggle label={federatedLabel ?? t('profile.federated')} value={field.value} onChange={field.onChange} />
        )}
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
              <DateField
                label={t('profile.licenceExpiresOn')}
                value={field.value}
                onChange={field.onChange}
                error={err(fieldState.error?.message)}
              />
            )}
          />
        </>
      ) : null}
    </>
  );
}

/** Name and phone: the part of the profile a user edits on the Fitxa tab. */
export function ContactFields({ control }: { control: Control<ProfileInput> }) {
  const { t } = useTranslation();
  const err = (m?: string) => (m ? t(m) : undefined);
  return (
    <>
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
    </>
  );
}

/** Form defaults from a stored profile row. */
export function profileDefaults(p: {
  full_name: string;
  phone: string | null;
  language: string;
  is_federated: boolean;
  licence_number: string | null;
  licence_expires_on: string | null;
}): ProfileInput {
  return {
    fullName: p.full_name,
    phone: p.phone ?? '',
    language: p.language === 'es' ? 'es' : 'ca',
    isFederated: p.is_federated,
    licenceNumber: p.licence_number ?? '',
    licenceExpiresOn: p.licence_expires_on ?? '',
  };
}
