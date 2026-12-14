import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform, StyleSheet, View } from 'react-native';

import { AdminTabs } from '@/admin/AdminTabs';
import { useAuth } from '@/auth/AuthProvider';
import { listMembers, MembershipError, removeMember, setAdmin } from '@/membership/api';
import { useLoader } from '@/lib/useLoader';
import { colors, radius } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Body, Notice, Title } from '@/ui/Text';

function confirm(message: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(message));
  return new Promise((resolve) =>
    Alert.alert('', message, [
      { text: 'No', style: 'cancel', onPress: () => resolve(false) },
      { text: 'OK', style: 'destructive', onPress: () => resolve(true) },
    ]),
  );
}

export default function MembersScreen() {
  const { t } = useTranslation();
  const { profile, refreshProfile } = useAuth();
  const { data: members, reload } = useLoader(listMembers);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const run = async (fn: () => Promise<void>) => {
    setErrorKey(null);
    try {
      await fn();
      reload();
      await refreshProfile();
    } catch (e) {
      setErrorKey(e instanceof MembershipError ? e.key : 'common.error');
    }
  };

  return (
    <Screen maxWidth={720}>
      <AdminTabs />
      <Title>{t('admin.membersTitle')}</Title>
      {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
      {members?.map((m) => (
        <View key={m.id} style={styles.card}>
          <Body style={{ fontWeight: '600' }}>
            {m.full_name || '—'} {m.role === 'admin' ? '· admin' : ''}
          </Body>
          <Body style={{ color: colors.sub }}>
            {m.phone ?? '—'} · {t(m.is_federated ? 'admin.federated' : 'admin.notFederated')}
            {m.licence_expires_on ? ` (${m.licence_expires_on})` : ''}
          </Body>
          <View style={styles.actions}>
            <Button
              label={t(m.role === 'admin' ? 'admin.removeAdmin' : 'admin.makeAdmin')}
              variant="outline"
              onPress={() => run(() => setAdmin(m.id, m.role !== 'admin'))}
            />
            {m.id !== profile?.id ? (
              <Button
                label={t('admin.remove')}
                variant="danger"
                onPress={async () => {
                  if (await confirm(t('admin.confirmRemove', { name: m.full_name }))) run(() => removeMember(m.id));
                }}
              />
            ) : null}
          </View>
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: 16, gap: 6 },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 8 },
});
