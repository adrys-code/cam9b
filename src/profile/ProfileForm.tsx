import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { Profile } from '@/auth/AuthProvider';
import { setLanguage } from '@/i18n';
import { supabase } from '@/lib/supabase';
import { Button } from '@/ui/Button';
import { Notice } from '@/ui/Text';
import { ContactFields, LicenceFields, profileDefaults, ProfileFields } from './ProfileFields';
import { profileSchema, type ProfileInput } from './schema';

/**
 * The user's own profile fields. `part`: `contact` is just name and phone (the Fitxa tab for users
 * who are not socis yet), `licence` just the federation licence (the Fitxa tab for everyone); each
 * saves only its own fields. Language lives in the Compte tab.
 */
export function ProfileForm({
  profile,
  onSaved,
  role,
  part = 'all',
}: {
  profile: Profile;
  onSaved: () => void;
  role?: string;
  part?: 'all' | 'contact' | 'licence';
}) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const { control, handleSubmit, formState } = useForm<ProfileInput>({
    resolver: zodResolver(profileSchema),
    // Name and phone only: the licence fields are neither shown nor saved, so their checks (a
    // federated profile needs an expiry date) must not block the save.
    defaultValues: part === 'contact' ? { ...profileDefaults(profile), isFederated: false } : profileDefaults(profile),
  });

  const onSubmit = handleSubmit(async (v) => {
    setStatus('idle');
    const contact = { full_name: v.fullName, phone: v.phone || null };
    const licence = {
      is_federated: v.isFederated,
      licence_number: v.isFederated ? v.licenceNumber || null : null,
      licence_expires_on: v.isFederated ? v.licenceExpiresOn || null : null,
    };
    const { error } = await supabase
      .from('profiles')
      .update(part === 'contact' ? contact : part === 'licence' ? licence : { ...contact, language: v.language, ...licence })
      .eq('id', profile.id);
    if (error) return setStatus('error');
    if (part === 'all') await setLanguage(v.language);
    setStatus('saved');
    onSaved();
  });

  return (
    <View style={{ gap: 16 }}>
      {part === 'contact' ? (
        <ContactFields control={control} />
      ) : part === 'licence' ? (
        <LicenceFields control={control} />
      ) : (
        <ProfileFields control={control} roleLabel={role ? t(`profile.roles.${role}`) : undefined} />
      )}
      {status === 'saved' ? <Notice tone="success">{t('common.saved')}</Notice> : null}
      {status === 'error' ? <Notice tone="error">{t('common.error')}</Notice> : null}
      <Button label={t('common.save')} onPress={() => onSubmit()} loading={formState.isSubmitting} />
    </View>
  );
}
