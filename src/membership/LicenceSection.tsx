import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useLoader } from '@/lib/useLoader';
import { colors, space } from '@/theme/tokens';
import { Card } from '@/ui/Card';
import { MonoLabel } from '@/ui/MonoLabel';
import { Body, Notice } from '@/ui/Text';

import { MembershipError } from './api';
import { getCatalogue } from './fees';
import { choiceOf } from './licences';
import { LicencePicker } from './LicencePicker';
import { getMemberForm, saveMemberLicence, type MemberFormInput } from './memberForm';
import { licenceText } from './MemberFormSection';

type Choice = Pick<MemberFormInput, 'federate' | 'federation' | 'code'>;

type Props = {
  userId: string;
  /** The fee's year (the one open in Tresoreria). */
  year: number;
  /** That year's fee is paid: the choice is locked (the junta changes it). */
  paid: boolean;
  /** After a saved choice: the fee's amount changes with it. */
  onChanged?: () => void;
  /** The junta's view (admin member page): editable even once paid. */
  admin?: boolean;
};

/**
 * «Llicència <year>» in the profile's Quota tab: whether to join a federation and which licence,
 * saved as soon as the choice is complete, so the fee card below shows what to pay. Once the fee
 * is paid it only shows what was chosen, with a note to talk to the junta.
 */
export function LicenceSection({ userId, year, paid, onChanged, admin = false }: Props) {
  const { t } = useTranslation();
  const load = useCallback(async () => {
    const [form, catalogue] = await Promise.all([getMemberForm(userId, year), getCatalogue(year)]);
    return { licence: form.licence, catalogue };
  }, [userId, year]);
  const { data, reload } = useLoader(load);
  const [value, setValue] = useState<Choice | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Start from what is stored, once it has loaded.
  useEffect(() => {
    if (!data || value) return;
    const l = data.licence;
    const choice = l ? choiceOf(l.federation, l.code) : null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- seeding the editable copy from the load
    setValue(l ? { federate: choice !== null, federation: choice?.federation ?? '', code: choice?.code ?? '' } : { federate: null, federation: '', code: '' });
  }, [data, value]);

  if (!data || !value) return null;

  const change = async (patch: Partial<Choice>) => {
    const next = { ...value, ...patch };
    setValue(next);
    setError(null);
    // Saved only once complete: «No», or «Sí» with a federation and a type.
    if (next.federate === null) return;
    const choice = next.federate ? choiceOf(next.federation, next.code) : null;
    if (next.federate && !choice) return;
    try {
      await saveMemberLicence(userId, year, choice);
      reload();
      onChanged?.();
    } catch (e) {
      setError(e instanceof MembershipError ? e.key : 'common.error');
    }
  };

  return (
    <Card style={styles.card}>
      <MonoLabel>{t('memberForm.summary.licence', { year })}</MonoLabel>
      {paid && !admin ? (
        <>
          <Body style={styles.value}>{licenceText(t, data.licence, data.catalogue)}</Body>
          <Notice>{t('memberForm.licenceLocked')}</Notice>
        </>
      ) : (
        <View style={styles.picker}>
          {paid ? <Notice>{t('memberForm.adminPaidLicence')}</Notice> : null}
          <LicencePicker value={value} onChange={(patch) => void change(patch)} catalogue={data.catalogue} />
          {error ? <Notice tone="error">{t(error)}</Notice> : null}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.paper },
  picker: { gap: space.md },
  value: { fontWeight: '600' },
});
