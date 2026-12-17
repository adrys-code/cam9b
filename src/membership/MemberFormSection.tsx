import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { TFunction } from 'i18next';

import { useLoader } from '@/lib/useLoader';
import { colors, fonts, space } from '@/theme/tokens';
import { formatCents } from '@/treasury/money';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { MonoLabel } from '@/ui/MonoLabel';
import { Body, Notice } from '@/ui/Text';

import { getCatalogue } from './fees';
import { choiceOf, priceOf, type Catalogue } from './licences';
import { MemberFormEditor } from './MemberFormEditor';
import { formStatus, getFormYear, getMemberForm, memberFormDefaults, saveMemberDetails, saveMemberForm, type StoredMemberForm } from './memberForm';

/** 'YYYY-MM-DD' (or ISO timestamp) → 'DD/MM/YYYY'. */
const dmy = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');

/**
 * "FEEC · B · 110,90 €", "No (quota CAM 9B · 30,00 €)", or "—" when not chosen for that year. The
 * amount only when `catalogue` (the form year's prices) is the licence's year.
 */
export function licenceText(
  t: TFunction,
  licence: StoredMemberForm['licence'] | { year: number; federation: string | null; code: string | null } | null,
  catalogue?: Catalogue | null,
): string {
  if (!licence) return t('memberForm.summary.noChoice');
  catalogue = catalogue?.year === licence.year ? catalogue : null;
  const choice = choiceOf(licence.federation, licence.code);
  const total = catalogue ? ` · ${formatCents(priceOf(catalogue, choice).totalCents)}` : '';
  return choice
    ? `${t('memberForm.licenceName', { federation: t(`memberForm.federationShort.${choice.federation}`), code: choice.code })}${total}`
    : `${t('memberForm.summary.clubOnly')}${total}`;
}

/** The stored form as label/value rows (profile, admin member page, requests). */
export function MemberFormSummary({
  form,
  phone,
  email,
  year,
  catalogue,
  layout = 'list',
  withLicence = true,
}: {
  form: StoredMemberForm;
  phone?: string | null;
  /** Shown after the phone when given (the member's own profile). */
  email?: string | null;
  /** The form's year (getFormYear), for the licence's label when there is no licence row. */
  year?: number;
  /** That year's prices (getCatalogue), for the licence's amount. */
  catalogue?: Catalogue | null;
  /** 'grid': two columns of short values, long ones across (the profile's Fitxa tab). */
  layout?: 'list' | 'grid';
  /** With the year's licence row (default); the profile's Fitxa leaves it to the Quota tab. */
  withLicence?: boolean;
}) {
  const { t } = useTranslation();
  const d = form.details;
  if (!d) return <Notice>{t('memberForm.summary.none')}</Notice>;
  // [label, value, wide]: in the grid, long values (address, licence, consent) take the whole row.
  const rows: [string, string, boolean?][] = [
    [t('memberForm.firstName'), d.first_name],
    [t('memberForm.lastName'), d.last_name],
    [t('memberForm.idDocument'), d.id_document],
    [t('memberForm.birthDate'), dmy(d.birth_date)],
    ...(phone !== undefined ? ([[t('profile.phone'), phone ?? '—']] as [string, string][]) : []),
    ...(email !== undefined ? ([[t('auth.email'), email ?? '—']] as [string, string][]) : []),
    [t('memberForm.address'), d.address, true],
    ...(withLicence
      ? ([[t('memberForm.summary.licence', { year: form.licence?.year ?? year ?? '' }), licenceText(t, form.licence, catalogue), true]] as [string, string, boolean][])
      : []),
    [t('memberForm.summary.whatsapp'), t(d.whatsapp ? 'common.yes' : 'common.no')],
    [t('memberForm.summary.consent'), t('memberForm.summary.consentOn', { date: dmy(d.consent_at) })],
  ];
  if (layout === 'grid') {
    return (
      <View style={styles.grid}>
        {rows.map(([label, value, wide]) => (
          <View key={label} style={wide ? styles.cellWide : styles.cell}>
            <MonoLabel size={10} tone="muted">
              {label}
            </MonoLabel>
            <Body style={styles.value}>{value}</Body>
          </View>
        ))}
      </View>
    );
  }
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
  /**
   * The profile's Fitxa tab: no card around it, "Editar" beside the title, the data as a two-column
   * grid with the phone and email (the only place the member edits them), and no licence: that is
   * chosen in the Quota tab (LicenceSection), where it locks once the fee is paid.
   */
  compact?: boolean;
};

/**
 * "Fitxa de soci <year>" on the profile (own) and on the admin's member page, for the year open in
 * Tresoreria (the year the fee is paid for; getFormYear): the stored form, a gentle note when
 * something is missing (never blocking anything else), and the editor on demand.
 */
export function MemberFormSection({ userId, profile, email, onSaved, admin = false, compact = false }: Props) {
  const { t } = useTranslation();
  const fetchForm = useCallback(async () => {
    const year = await getFormYear();
    const [form, catalogue] = await Promise.all([getMemberForm(userId, year), getCatalogue(year)]);
    return { year, form, catalogue };
  }, [userId]);
  const { data, reload } = useLoader(fetchForm);
  const [editing, setEditing] = useState(false);
  if (data === undefined) return null;
  const { year, form, catalogue } = data;
  const stored = formStatus(form, profile.phone);
  // The Fitxa without the licence: a missing choice is the Quota tab's business.
  const status = compact && stored === 'licence' ? 'complete' : stored;

  const title = <MonoLabel>{t('memberForm.sectionTitle', { year })}</MonoLabel>;
  const editButton = (
    <Button
      label={t(status === 'missing' && !form.details ? 'memberForm.fill' : 'memberForm.edit')}
      variant={status === 'complete' ? 'outline' : 'accent'}
      compact
      onPress={() => setEditing(true)}
    />
  );
  const body = (
    <>
      {status === 'missing' ? (
        // Filled in but without the phone (a field of the form): say just that.
        <Notice>{t(form.details ? (admin ? 'memberForm.adminPhoneMissing' : 'memberForm.phoneMissing') : admin ? 'memberForm.adminMissing' : 'memberForm.prompt')}</Notice>
      ) : null}
      {status === 'licence' ? <Notice>{t(admin ? 'memberForm.adminLicenceMissing' : 'memberForm.licencePrompt', { year })}</Notice> : null}
      {editing ? (
        <>
          <MemberFormEditor
            initial={memberFormDefaults(form, profile)}
            email={email}
            submitLabel={t('memberForm.save')}
            year={year}
            catalogue={catalogue}
            withLicence={!compact}
            onSubmit={async (v) => {
              await (compact ? saveMemberDetails(userId, v) : saveMemberForm(userId, v, year));
              setEditing(false);
              reload();
              await onSaved?.();
            }}
          />
          <Button label={t('common.cancel')} variant="ghost" onPress={() => setEditing(false)} />
        </>
      ) : compact ? (
        form.details ? (
          <MemberFormSummary form={form} year={year} catalogue={catalogue} phone={profile.phone} email={email} layout="grid" withLicence={false} />
        ) : null
      ) : (
        <>
          {form.details ? <MemberFormSummary form={form} year={year} catalogue={catalogue} /> : null}
          <View style={styles.actions}>{editButton}</View>
        </>
      )}
    </>
  );

  if (compact) {
    return (
      <View style={styles.bare}>
        <View style={styles.head}>
          {title}
          {editing ? null : editButton}
        </View>
        {body}
      </View>
    );
  }
  return (
    <Card style={styles.card}>
      {title}
      {body}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.paper },
  rows: { gap: space.sm },
  row: { gap: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  bare: { gap: space.md },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md },
  // Two per row (minus half the column gap); long values across. A hairline under each, as in fact rows.
  cell: { width: '47%', flexGrow: 1, gap: 2, paddingVertical: space.sm, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  cellWide: { width: '100%', gap: 2, paddingVertical: space.sm, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  value: { fontFamily: fonts.bodySemiBold, fontSize: 15, lineHeight: 21 },
});
