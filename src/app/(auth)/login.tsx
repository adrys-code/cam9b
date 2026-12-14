import { zodResolver } from '@hookform/resolvers/zod';
import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { authErrorKey } from '@/auth/errors';
import { GoogleButton } from '@/auth/GoogleButton';
import { emailRedirectUrl } from '@/auth/oauth';
import { loginSchema, type LoginInput } from '@/auth/schemas';
import { supabase } from '@/lib/supabase';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Body, Notice, Title } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

export default function LoginScreen() {
  const { t } = useTranslation();
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const { control, handleSubmit, getValues, formState } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setErrorKey(null);
    setInfo(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return setErrorKey(authErrorKey(error));
    router.replace('/');
  });

  const resend = async () => {
    const email = loginSchema.shape.email.safeParse(getValues('email'));
    if (!email.success) return;
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.data,
      options: { emailRedirectTo: emailRedirectUrl() },
    });
    setInfo(error ? t(authErrorKey(error)) : t('auth.resent'));
  };

  return (
    <Screen>
      <Title>{t('auth.loginTitle')}</Title>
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
            autoComplete="current-password"
            error={fieldState.error?.message && t(fieldState.error.message)}
          />
        )}
      />
      {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
      {errorKey === 'auth.errors.emailNotConfirmed' ? (
        <Button label={t('auth.resend')} variant="ghost" onPress={resend} />
      ) : null}
      {info ? <Notice tone="success">{info}</Notice> : null}
      <Button label={t('auth.loginButton')} onPress={() => onSubmit()} loading={formState.isSubmitting} />
      <Body style={{ textAlign: 'center' }}>{t('auth.or')}</Body>
      <GoogleButton onError={setErrorKey} />
      <Link href="/forgot-password">
        <Body>{t('auth.forgot')}</Body>
      </Link>
      <Link href="/register">
        <Body>{t('auth.noAccount')}</Body>
      </Link>
    </Screen>
  );
}
