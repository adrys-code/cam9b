import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AdminTabs } from '@/admin/AdminTabs';
import { approveRequest, listPendingRequests, MembershipError, rejectRequest, type MembershipRequest } from '@/membership/api';
import { getCatalogue } from '@/membership/fees';
import type { Catalogue } from '@/membership/licences';
import { getFormYear, listMemberForms, type StoredMemberForm } from '@/membership/memberForm';
import { MemberFormSummary } from '@/membership/MemberFormSection';
import { useLoader } from '@/lib/useLoader';
import { colors, fonts, radius } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Body, Notice, Title } from '@/ui/Text';

export default function RequestsScreen() {
  const { t, i18n } = useTranslation();
  const { data, reload } = useLoader(loadRequests);
  const requests = data?.requests;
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
      <AdminTabs pending={requests?.length} />
      <Title>{t('admin.requestsTitle')}</Title>
      {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
      {requests?.length === 0 ? <Body>{t('admin.noRequests')}</Body> : null}
      {requests?.map((r) => (
        <View key={r.id} style={styles.card}>
          <Body style={styles.name}>{r.full_name}</Body>
          <Body>{r.phone}</Body>
          {r.motivation ? <Body style={styles.sub}>“{r.motivation}”</Body> : null}
          {/* The club's form, if they sent it (a one-step join sends it after confirming the email). */}
          <MemberFormSummary form={data?.forms.get(r.user_id) ?? { details: null, licence: null }} year={data?.year} catalogue={data?.catalogue} />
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

/** Pending requests with each person's form (admins read every form). */
async function loadRequests(): Promise<{ requests: MembershipRequest[]; forms: Map<string, StoredMemberForm>; year: number; catalogue: Catalogue | null }> {
  const [requests, year] = await Promise.all([listPendingRequests(), getFormYear()]);
  const [forms, catalogue] = await Promise.all([listMemberForms(requests.map((r) => r.user_id), year), getCatalogue(year)]);
  return { requests, forms, year, catalogue };
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.panel, padding: 16, gap: 6 },
  name: { fontFamily: fonts.bodySemiBold },
  sub: { color: colors.sub },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 8 },
});
