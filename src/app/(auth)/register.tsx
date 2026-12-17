import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { authErrorKey } from '@/auth/errors';
import { GoogleButton } from '@/auth/GoogleButton';
import { emailRedirectUrl } from '@/auth/oauth';
import { joinSchema, registerSchema, type JoinInput } from '@/auth/schemas';
import i18n from 'i18next';
import { supabase } from '@/lib/supabase';
import { saveRequestDraft } from '@/membership/requestDraft';
import { RequestFields } from '@/membership/RequestFields';
import { Button } from '@/ui/Button';
import { MonoLabel } from '@/ui/MonoLabel';
import { Screen } from '@/ui/Screen';
import { TextLink } from '@/ui/TextLink';
import { Body, Notice, Title } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

// /register creates an account. /register?join=1 ("Vull ser soci") is the one-step join form:
// the same account fields plus the membership request ones, sent as user metadata so the
// database creates the request as soon as the email is confirmed (no session needed here).
export default function RegisterScreen() {
  const { t } = useTranslation();
  const { join: joinParam } = useLocalSearchParams<{ join?: string }>();
  const join = joinParam === '1';
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const { control, handleSubmit, formState, setValue } = useForm<JoinInput>({
    // Plain mode validates only the account fields; the request ones keep their defaults.
    resolver: zodResolver(join ? joinSchema : registerSchema) as never,
    defaultValues: { fullName: '', email: '', password: '', phone: '', motivation: '' },
  });
  const loginHref = join ? `/login?next=${encodeURIComponent('/membership')}` : '/login';

  const onSubmit = handleSubmit(async ({ fullName, email, password, phone, motivation }) => {
    setErrorKey(null);
    const data: Record<string, unknown> = { full_name: fullName, language: i18n.language };
    // Only what the request needs: the club's form (ID, birth date, address...) is personal data
    // and never rides in the user metadata. It is filled in on /membership once signed in.
    if (join) data.join = { phone, motivation };
    const { data: res, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: emailRedirectUrl(), data },
    });
    if (error) return setErrorKey(authErrorKey(error));
    // Supabase hides existing accounts: an empty identities list means the email is taken.
    if (res.user && res.user.identities?.length === 0) return setErrorKey('auth.errors.userExists');
    // Confirmations off: already signed in, and the request already exists.
    if (join && res.session) return router.replace('/membership');
    setSent(true);
  });

  const request = useWatch({ control, name: ['phone', 'motivation'] });
  const title = join ? t('membership.title') : t('auth.registerTitle');

  if (sent) {
    return (
      <Screen card>
        <Title>{title}</Title>
        <Notice tone="success">{t(join ? 'membership.joinSent' : 'auth.checkEmail')}</Notice>
        <TextLink href={loginHref} label={t('auth.haveAccount')} />
      </Screen>
    );
  }


  return (
    <Screen card>
      <Title>{title}</Title>
      {join ? <Body>{t('membership.joinIntro')}</Body> : null}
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
      {join ? (
        <RequestFields
          value={{ phone: request[0], motivation: request[1] }}
          onChange={(patch) => {
            for (const [k, v] of Object.entries(patch)) setValue(k as 'phone', v as never, { shouldValidate: formState.isSubmitted });
          }}
          errors={{ phone: formState.errors.phone?.message, motivation: formState.errors.motivation?.message }}
        />
      ) : null}
      {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
      <Button
        label={join ? t('membership.submit') : t('auth.registerButton')}
        variant={join ? 'accent' : undefined}
        onPress={() => onSubmit()}
        loading={formState.isSubmitting}
      />
      <MonoLabel tone="muted" style={{ textAlign: 'center' }}>{t('auth.or')}</MonoLabel>
      {/* Google can't carry the request fields: it comes back to /membership, prefilled, to finish there. */}
      <GoogleButton
        onError={setErrorKey}
        next={join ? '/membership' : undefined}
        onStart={join ? () => saveRequestDraft({ phone: request[0], motivation: request[1] }) : undefined}
      />
      <TextLink href={loginHref} label={t('auth.haveAccount')} />
    </Screen>
  );
}
