import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { authErrorKey } from '@/auth/errors';
import { resetSchema, type ResetInput } from '@/auth/schemas';
import { supabase } from '@/lib/supabase';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Notice, Title } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

export default function ResetPasswordScreen() {
  const { t } = useTranslation();
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<ResetInput>({
    resolver: zodResolver(resetSchema),
    defaultValues: { password: '', confirm: '' },
  });

  const onSubmit = handleSubmit(async ({ password }) => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return setErrorKey(authErrorKey(error));
    router.replace('/');
  });

  return (
    <Screen card>
      <Title>{t('auth.resetTitle')}</Title>
      {(['password', 'confirm'] as const).map((name) => (
        <Controller
          key={name}
          control={control}
          name={name}
          render={({ field, fieldState }) => (
            <TextField
              label={t(name === 'password' ? 'auth.password' : 'auth.confirmPassword')}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              secureTextEntry
              autoComplete="new-password"
              error={fieldState.error?.message && t(fieldState.error.message)}
            />
          )}
        />
      ))}
      {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
      <Button label={t('auth.resetButton')} onPress={() => onSubmit()} loading={formState.isSubmitting} />
    </Screen>
  );
}
