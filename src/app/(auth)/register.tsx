import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { authErrorKey } from '@/auth/errors';
import { GoogleButton } from '@/auth/GoogleButton';
import { emailRedirectUrl } from '@/auth/oauth';
import { registerSchema, type RegisterInput } from '@/auth/schemas';
import i18n from 'i18next';
import { supabase } from '@/lib/supabase';
import { Button } from '@/ui/Button';
import { MonoLabel } from '@/ui/MonoLabel';
import { Screen } from '@/ui/Screen';
import { TextLink } from '@/ui/TextLink';
import { Notice, Title } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

export default function RegisterScreen() {
  const { t } = useTranslation();
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const { control, handleSubmit, formState } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', password: '' },
  });

  const onSubmit = handleSubmit(async ({ fullName, email, password }) => {
    setErrorKey(null);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: emailRedirectUrl(), data: { full_name: fullName, language: i18n.language } },
    });
    if (error) return setErrorKey(authErrorKey(error));
    // Supabase hides existing accounts: an empty identities list means the email is taken.
    if (data.user && data.user.identities?.length === 0) return setErrorKey('auth.errors.userExists');
    setSent(true);
  });

  if (sent) {
    return (
      <Screen card>
        <Title>{t('auth.registerTitle')}</Title>
        <Notice tone="success">{t('auth.checkEmail')}</Notice>
        <TextLink href="/login" label={t('auth.haveAccount')} />
      </Screen>
    );
  }

  return (
    <Screen card>
      <Title>{t('auth.registerTitle')}</Title>
      <Controller
        control={control}
        name="fullName"
        render={({ field, fieldState }) => (
          <TextField
            label={t('auth.fullName')}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            autoComplete="name"
            error={fieldState.error?.message && t(fieldState.error.message)}
          />
        )}
      />
      <Controller
        control={control}
        name="email"
        render={({ field, fieldState }) => (
          <TextField
            label={t('auth.email')}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            error={fieldState.error?.message && t(fieldState.error.message)}
          />
        )}
      />
      <Controller
        control={control}
        name="password"
        render={({ field, fieldState }) => (
          <TextField
            label={t('auth.password')}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            secureTextEntry
            autoComplete="new-password"
            error={fieldState.error?.message && t(fieldState.error.message)}
          />
        )}
      />
      {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
      <Button label={t('auth.registerButton')} onPress={() => onSubmit()} loading={formState.isSubmitting} />
      <MonoLabel tone="muted" style={{ textAlign: 'center' }}>{t('auth.or')}</MonoLabel>
      <GoogleButton onError={setErrorKey} />
      <TextLink href="/login" label={t('auth.haveAccount')} />
    </Screen>
  );
}
