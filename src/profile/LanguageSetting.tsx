import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { setLanguage } from '@/i18n';
import { supabase } from '@/lib/supabase';
import { SegmentedChoice } from '@/ui/Choice';
import { Notice } from '@/ui/Text';

type Lang = 'ca' | 'es';

/** The app language (profiles.language), saved and applied as soon as it is picked. */
export function LanguageSetting({ userId, language, onSaved }: { userId: string; language: string; onSaved: () => void }) {
  const { t } = useTranslation();
  const [value, setValue] = useState<Lang>(language === 'es' ? 'es' : 'ca');
  const [failed, setFailed] = useState(false);

  const change = async (next: Lang) => {
    if (next === value) return;
    const before = value;
    setFailed(false);
    setValue(next);
    const { error } = await supabase.from('profiles').update({ language: next }).eq('id', userId);
    if (error) {
      setValue(before);
      setFailed(true);
      return;
    }
    await setLanguage(next);
    onSaved();
  };

  return (
    <View style={{ gap: 8 }}>
      <SegmentedChoice
        label={t('common.language')}
        hideLabel
        value={value}
        onChange={(v) => void change(v)}
        options={[
          { value: 'ca', label: t('common.languages.ca') },
          { value: 'es', label: t('common.languages.es') },
        ]}
      />
      {failed ? <Notice tone="error">{t('common.error')}</Notice> : null}
    </View>
  );
}
