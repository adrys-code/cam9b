import { Link } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { approveRequest, listPendingRequests, MembershipError, rejectRequest } from '@/membership/api';
import { useLoader } from '@/lib/useLoader';
import { colors, fonts, radius } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Body, Notice, Title } from '@/ui/Text';

export default function RequestsScreen() {
  const { t, i18n } = useTranslation();
  const { data: requests, reload } = useLoader(listPendingRequests);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const act = async (id: string, fn: (id: string) => Promise<void>) => {
    setBusyId(id);
    setErrorKey(null);
    try {
      await fn(id);
      reload();
    } catch (e) {
      setErrorKey(e instanceof MembershipError ? e.key : 'common.error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Screen maxWidth={720}>
      <Title>{t('admin.requestsTitle')}</Title>
      <Link href="/admin/members">
        <Body>{t('admin.membersTitle')} →</Body>
      </Link>
      {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
      {requests?.length === 0 ? <Body>{t('admin.noRequests')}</Body> : null}
      {requests?.map((r) => (
        <View key={r.id} style={styles.card}>
          <Body style={styles.name}>{r.full_name}</Body>
          <Body>{r.phone} · {t(r.is_federated ? 'admin.federated' : 'admin.notFederated')}</Body>
          {r.motivation ? <Body style={styles.sub}>“{r.motivation}”</Body> : null}
          <Body style={styles.sub}>
            {t('admin.requestedOn', { date: new Date(r.created_at).toLocaleDateString(i18n.language) })}
          </Body>
          <View style={styles.actions}>
            <Button label={t('admin.approve')} onPress={() => act(r.id, approveRequest)} loading={busyId === r.id} />
            <Button label={t('admin.reject')} variant="outline" onPress={() => act(r.id, rejectRequest)} disabled={busyId === r.id} />
          </View>
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: 16, gap: 6 },
  name: { fontFamily: fonts.bodySemiBold },
  sub: { color: colors.sub },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 8 },
});
