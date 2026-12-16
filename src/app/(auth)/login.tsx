import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { safeNext } from '@/auth/callback';
import { authErrorKey } from '@/auth/errors';
import { GoogleButton } from '@/auth/GoogleButton';
import { emailRedirectUrl } from '@/auth/oauth';
import { pickSavedPassword, savePassword, type SavedPassword } from '@/auth/passwordManager';
import { loginSchema, type LoginInput } from '@/auth/schemas';
import { supabase } from '@/lib/supabase';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { TextLink } from '@/ui/TextLink';
import { Headline } from '@/ui/Headline';
import { MonoLabel } from '@/ui/MonoLabel';
import { Notice } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

export default function LoginScreen() {
  const { t } = useTranslation();
  // Where to go after logging in, e.g. /membership from "Vull ser soci" (same-site paths only).
  const next = safeNext(useLocalSearchParams<{ next?: string }>().next);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const { control, handleSubmit, getValues, setValue, formState } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  // What the password manager filled in: no point offering to save exactly that again.
  const [picked, setPicked] = useState<SavedPassword | null>(null);

  const logIn = async (email: string, password: string, offerSave: boolean) => {
    setErrorKey(null);
    setInfo(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return setErrorKey(authErrorKey(error));
    if (offerSave) void savePassword(email, password);
    router.replace(next as never);
  };

  const onSubmit = handleSubmit(({ email, password }) =>
    logIn(email, password, !(picked?.email === email && picked.password === password)),
  );

  // Android: offer the passwords saved in Google's password manager once, while the form is empty;
  // picking one signs in straight away.
  useEffect(() => {
    let active = true;
    void pickSavedPassword().then((saved) => {
      if (!active || !saved || getValues('email') || getValues('password')) return;
      setPicked(saved);
      setValue('email', saved.email);
      setValue('password', saved.password);
      void logIn(saved.email, saved.password, false);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per visit to the screen
  }, []);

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
    <Screen card>
      <View style={{ gap: 12 }}>
        <MonoLabel size={11}>{t('auth.loginTitle')}</MonoLabel>
        <Headline line1={t('auth.areaTitle')} line2={t('auth.areaTitleAccent')} size="small" level={1} />
      </View>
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
      <MonoLabel tone="muted" style={{ textAlign: 'center' }}>{t('auth.or')}</MonoLabel>
      <GoogleButton onError={setErrorKey} next={next} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <TextLink href="/forgot-password" label={t('auth.forgot')} />
        <TextLink href={next === '/membership' ? '/register?join=1' : '/register'} label={t('auth.noAccount')} />
      </View>
    </Screen>
  );
}
