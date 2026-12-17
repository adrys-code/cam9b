import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { TFunction } from 'i18next';

import { useLoader } from '@/lib/useLoader';
import { colors, space } from '@/theme/tokens';
import { formatCents } from '@/treasury/money';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { MonoLabel } from '@/ui/MonoLabel';
import { Body, Notice } from '@/ui/Text';

import { catalogueFor, choiceOf, LICENCE_YEAR, priceOf } from './licences';
import { MemberFormEditor } from './MemberFormEditor';
import { formStatus, getFormYear, getMemberForm, memberFormDefaults, saveMemberForm, type StoredMemberForm } from './memberForm';

/** 'YYYY-MM-DD' (or ISO timestamp) → 'DD/MM/YYYY'. */
const dmy = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');

/** "FEEC · B · 110,90 €", "No (quota CAM 9B · 30,00 €)", or "—" when not chosen for that year. */
export function licenceText(t: TFunction, licence: StoredMemberForm['licence'] | { year: number; federation: string | null; code: string | null } | null): string {
  if (!licence) return t('memberForm.summary.noChoice');
  const catalogue = catalogueFor(licence.year);
  const choice = choiceOf(licence.federation, licence.code);
  const total = catalogue ? ` · ${formatCents(priceOf(catalogue, choice).totalCents)}` : '';
  return choice
    ? `${t('memberForm.licenceName', { federation: t(`memberForm.federationShort.${choice.federation}`), code: choice.code })}${total}`
    : `${t('memberForm.summary.clubOnly')}${total}`;
}

/** The stored form as label/value rows (profile, admin member page, requests). */
export function MemberFormSummary({ form, phone, year = LICENCE_YEAR }: { form: StoredMemberForm; phone?: string | null; year?: number }) {
  const { t } = useTranslation();
  const d = form.details;
  if (!d) return <Notice>{t('memberForm.summary.none')}</Notice>;
  const rows: [string, string][] = [
    [t('memberForm.firstName'), d.first_name],
    [t('memberForm.lastName'), d.last_name],
    [t('memberForm.idDocument'), d.id_document],
    [t('memberForm.birthDate'), dmy(d.birth_date)],
    ...(phone !== undefined ? ([[t('profile.phone'), phone ?? '—']] as [string, string][]) : []),
    [t('memberForm.address'), d.address],
    [t('memberForm.summary.licence', { year: form.licence?.year ?? year }), licenceText(t, form.licence)],
    [t('memberForm.summary.whatsapp'), t(d.whatsapp ? 'common.yes' : 'common.no')],
    [t('memberForm.summary.consent'), t('memberForm.summary.consentOn', { date: dmy(d.consent_at) })],
  ];
  return (
    <View style={styles.rows}>
      {rows.map(([label, value]) => (
        <View key={label} style={styles.row}>
          <MonoLabel size={11} tone="muted">
            {label}
          </MonoLabel>
          <Body>{value}</Body>
        </View>
      ))}
    </View>
  );
}

type Props = {
  userId: string;
  /** For a first fill (name split in two, phone). */
  profile: { full_name: string; phone: string | null };
  email?: string | null;
  /** After a save (the phone in profiles changed too). */
  onSaved?: () => void | Promise<void>;
  /** The admin's view of someone else's form: no nudging, just the data and "Editar". */
  admin?: boolean;
};

/**
 * "Fitxa de soci <year>" on the profile (own) and on the admin's member page, for the year open in
 * Tresoreria (the year the fee is paid for; getFormYear): the stored form, a gentle note when
 * something is missing (never blocking anything else), and the editor on demand.
 */
export function MemberFormSection({ userId, profile, email, onSaved, admin = false }: Props) {
  const { t } = useTranslation();
  const fetchForm = useCallback(async () => {
    const year = await getFormYear();
    return { year, form: await getMemberForm(userId, year) };
  }, [userId]);
  const { data, reload } = useLoader(fetchForm);
  const [editing, setEditing] = useState(false);
  if (data === undefined) return null;
  const { year, form } = data;
  const status = formStatus(form, profile.phone);

  return (
    <Card style={styles.card}>
      <MonoLabel>{t('memberForm.sectionTitle', { year })}</MonoLabel>
      {status === 'missing' ? <Notice>{t(admin ? 'memberForm.adminMissing' : 'memberForm.prompt')}</Notice> : null}
      {status === 'licence' ? <Notice>{t(admin ? 'memberForm.adminLicenceMissing' : 'memberForm.licencePrompt', { year })}</Notice> : null}
      {editing ? (
        <>
          <MemberFormEditor
            initial={memberFormDefaults(form, profile)}
            email={email}
            submitLabel={t('memberForm.save')}
            year={year}
            onSubmit={async (v) => {
              await saveMemberForm(userId, v, year);
              setEditing(false);
              reload();
              await onSaved?.();
            }}
          />
          <Button label={t('common.cancel')} variant="ghost" onPress={() => setEditing(false)} />
        </>
      ) : (
        <>
          {form.details ? <MemberFormSummary form={form} year={year} /> : null}
          <View style={styles.actions}>
            <Button
              label={t(status === 'missing' && !form.details ? 'memberForm.fill' : 'memberForm.edit')}
              variant={status === 'complete' ? 'outline' : 'accent'}
              compact
              onPress={() => setEditing(true)}
            />
          </View>
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.paper },
  rows: { gap: space.sm },
  row: { gap: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
