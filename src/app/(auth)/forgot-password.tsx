import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { authErrorKey } from '@/auth/errors';
import { authRedirectUrl } from '@/auth/oauth';
import { forgotSchema, type ForgotInput } from '@/auth/schemas';
import { supabase } from '@/lib/supabase';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Body, Notice, Title } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

export default function ForgotPasswordScreen() {
  const { t } = useTranslation();
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const { control, handleSubmit, formState } = useForm<ForgotInput>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = handleSubmit(async ({ email }) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${authRedirectUrl()}?next=/reset-password`,
    });
    setMessage(error ? { tone: 'error', text: t(authErrorKey(error)) } : { tone: 'success', text: t('auth.forgotSent') });
  });

  return (
    <Screen>
      <Title>{t('auth.forgotTitle')}</Title>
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
            keyboardType="email-address"
            error={fieldState.error?.message && t(fieldState.error.message)}
          />
        )}
      />
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <Button label={t('auth.forgotButton')} onPress={() => onSubmit()} loading={formState.isSubmitting} />
      <Link href="/login">
        <Body>{t('common.back')}</Body>
      </Link>
    </Screen>
  );
}
