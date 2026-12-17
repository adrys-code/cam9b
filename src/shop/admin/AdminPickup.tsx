import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { TextField } from '@/ui/TextField';
import { Body, Notice } from '@/ui/Text';

import { saveShopSettings, type ShopSettings } from '../api';

/** Admin › Botiga › Recollida: where and when orders are picked up and how long they take. */
export function AdminPickup({ settings, adminId, onSaved }: { settings: ShopSettings; adminId: string; onSaved: () => void }) {
  const { t } = useTranslation();
  const [s, setS] = useState(settings);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const save = async () => {
    setState('saving');
    try {
      await saveShopSettings(s, adminId);
      setState('saved');
      onSaved();
    } catch {
      setState('error');
    }
  };
  const edit = (next: ShopSettings) => {
    setS(next);
    setState('idle');
  };
  return (
    <View style={styles.wrap}>
      <Body>{t('shop.admin.settings.help')}</Body>
      <TextField label={t('shop.admin.settings.place')} value={s.pickupPlace} onChangeText={(v) => edit({ ...s, pickupPlace: v })} />
      <TextField label={t('shop.admin.settings.hoursCa')} value={s.pickupHours.ca} onChangeText={(v) => edit({ ...s, pickupHours: { ...s.pickupHours, ca: v } })} />
      <TextField label={t('shop.admin.settings.hoursEs')} value={s.pickupHours.es} onChangeText={(v) => edit({ ...s, pickupHours: { ...s.pickupHours, es: v } })} />
      <TextField label={t('shop.admin.settings.leadCa')} value={s.leadTime.ca} onChangeText={(v) => edit({ ...s, leadTime: { ...s.leadTime, ca: v } })} />
      <TextField label={t('shop.admin.settings.leadEs')} value={s.leadTime.es} onChangeText={(v) => edit({ ...s, leadTime: { ...s.leadTime, es: v } })} />
      {state === 'saved' ? <Notice tone="success">{t('shop.admin.settings.saved')}</Notice> : null}
      {state === 'error' ? <Notice tone="error">{t('common.unexpectedError')}</Notice> : null}
      <View style={styles.actions}>
        <Button
          label={t('shop.admin.settings.save')}
          loading={state === 'saving'}
          disabled={!s.pickupPlace.trim() || !s.pickupHours.ca.trim() || !s.pickupHours.es.trim()}
          onPress={save}
          testID="save-pickup"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md, maxWidth: 560 },
  actions: { flexDirection: 'row' },
});
