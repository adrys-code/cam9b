import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, space } from '@/theme/tokens';
import { Card } from '@/ui/Card';
import { SegmentedChoice } from '@/ui/Choice';
import { DateField } from '@/ui/DateField';
import { MonoLabel } from '@/ui/MonoLabel';
import { Body } from '@/ui/Text';
import { fieldError, TextField } from '@/ui/TextField';
import { formatCents } from '@/treasury/money';

import { CLUB_PAYMENT, FEDERATIONS, LICENCE_CODES, priceOf, type Catalogue, type Federation, type LicenceCode } from './licences';
import { formChoice, type MemberFormErrors, type MemberFormInput, type YesNo } from './memberForm';

type Props = {
  value: MemberFormInput;
  onChange: (patch: Partial<MemberFormInput>) => void;
  /** i18n keys per field (shown once the person tried to send). */
  errors?: MemberFormErrors;
  /** The account email, shown read-only: the form reuses it. */
  email?: string | null;
  /** 'YYYY-MM-DD': the latest birth date the calendar offers. */
  today?: string;
  /** The form's year (getFormYear). */
  year: number;
  /** Its prices (getCatalogue); null while Tresoreria has not set them: the form works without amounts. */
  catalogue: Catalogue | null;
};

const yesNoValue = (v: YesNo): 'yes' | 'no' | '' => (v === null ? '' : v ? 'yes' : 'no');

/**
 * The club's form («Fitxa d'inscripció»), in its order: name, ID, birth date, phone, email,
 * address, «Et vols federar?» with the licence and what to pay, WhatsApp and the consent.
 * Used by /membership, the profile and the admin's member page.
 */
export function MemberFormFields({ value, onChange, errors, email, today, year, catalogue }: Props) {
  const { t } = useTranslation();
  const err = (k: keyof MemberFormInput) => (errors?.[k] ? t(errors[k]!) : undefined);
  const req = (label: string) => `${label} *`;
  const yesNo = [
    { value: 'yes' as const, label: t('common.yes') },
    { value: 'no' as const, label: t('common.no') },
  ];
  const choice = formChoice(value);
  const price = catalogue ? priceOf(catalogue, choice) : null;

  return (
    <>
      <TextField
        label={req(t('memberForm.firstName'))}
        value={value.firstName}
        onChangeText={(firstName) => onChange({ firstName })}
        autoComplete="given-name"
        error={err('firstName')}
      />
      <TextField
        label={req(t('memberForm.lastName'))}
        value={value.lastName}
        onChangeText={(lastName) => onChange({ lastName })}
        autoComplete="family-name"
        error={err('lastName')}
      />
      <TextField
        label={req(t('memberForm.idDocument'))}
        value={value.idDocument}
        onChangeText={(idDocument) => onChange({ idDocument })}
        autoCapitalize="characters"
        autoCorrect={false}
        error={err('idDocument')}
      />
      <DateField
        label={req(t('memberForm.birthDate'))}
        value={value.birthDate}
        onChange={(birthDate) => onChange({ birthDate })}
        min="1900-01-01"
        max={today}
        error={err('birthDate')}
      />
      <TextField
        label={req(t('profile.phone'))}
        value={value.phone}
        onChangeText={(phone) => onChange({ phone })}
        keyboardType="phone-pad"
        autoComplete="tel"
        error={err('phone')}
      />
      {email ? (
        <View style={styles.readOnly}>
          <MonoLabel size={11}>{t('auth.email')}</MonoLabel>
          <Body>{email}</Body>
        </View>
      ) : null}
      <TextField
        label={req(t('memberForm.address'))}
        placeholder={t('memberForm.addressHint')}
        value={value.address}
        onChangeText={(address) => onChange({ address })}
        autoComplete="street-address"
        multiline
        style={styles.multiline}
        error={err('address')}
      />

      <Question text={req(t('memberForm.federate'))} error={err('federate')}>
        <SegmentedChoice
          label={t('memberForm.federate')}
          hideLabel
          value={yesNoValue(value.federate)}
          onChange={(v) => onChange({ federate: v === 'yes' })}
          options={yesNo}
        />
      </Question>
      {value.federate ? (
        <View style={styles.group}>
          <SegmentedChoice<Federation | ''>
            label={req(t('memberForm.federation'))}
            value={value.federation}
            onChange={(federation) => onChange({ federation })}
            options={FEDERATIONS.map((f) => ({ value: f, label: t(`memberForm.federations.${f}`) }))}
          />
          {value.federation ? (
            <SegmentedChoice<LicenceCode | ''>
              label={req(t('memberForm.licence'))}
              value={value.code}
              onChange={(code) => onChange({ code })}
              options={LICENCE_CODES.map((c) => ({
                value: c,
                label: catalogue ? `${c} · ${formatCents(priceOf(catalogue, { federation: value.federation as Federation, code: c }).totalCents)}` : c,
              }))}
            />
          ) : null}
          {err('code') ? <ErrorText>{err('code')}</ErrorText> : null}
        </View>
      ) : null}
      {value.federate !== null ? (
        <Card>
          <MonoLabel size={11}>{t('memberForm.payment.title', { year })}</MonoLabel>
          {price ? (
            <>
              <Text style={styles.total}>{formatCents(price.totalCents)}</Text>
              <Body style={styles.muted}>
                {choice
                  ? t('memberForm.payment.licenceBreakdown', {
                      licence: t('memberForm.licenceName', { federation: t(`memberForm.federationShort.${choice.federation}`), code: choice.code }),
                      federation: formatCents(price.federationCents),
                      club: formatCents(price.clubCents),
                    })
                  : t('memberForm.payment.clubOnly', { club: formatCents(price.clubCents) })}
              </Body>
            </>
          ) : (
            <Body style={styles.muted}>{t('memberForm.payment.noPrices', { year })}</Body>
          )}
          <Body>{t('memberForm.payment.instructions')}</Body>
          {CLUB_PAYMENT.bankAccount ? (
            <Body>{t('memberForm.payment.account', { account: CLUB_PAYMENT.bankAccount })}</Body>
          ) : (
            <Body style={styles.muted}>{t('memberForm.payment.accountPending')}</Body>
          )}
          <Body>{t('memberForm.payment.receipt', { email: CLUB_PAYMENT.contactEmail })}</Body>
          <Body style={styles.muted}>{t('memberForm.payment.other', { email: CLUB_PAYMENT.contactEmail, phone: CLUB_PAYMENT.contactPhone })}</Body>
        </Card>
      ) : null}

      <Question text={req(t('memberForm.whatsapp'))} error={err('whatsapp')}>
        <SegmentedChoice
          label={t('memberForm.whatsapp')}
          hideLabel
          value={yesNoValue(value.whatsapp)}
          onChange={(v) => onChange({ whatsapp: v === 'yes' })}
          options={yesNo}
        />
      </Question>
      <Question text={req(t('memberForm.consent'))} error={err('consent')}>
        <SegmentedChoice
          label={t('memberForm.consent')}
          hideLabel
          value={yesNoValue(value.consent)}
          onChange={(v) => onChange({ consent: v === 'yes' })}
          options={yesNo}
        />
      </Question>
    </>
  );
}

function Question({ text, error, children }: { text: string; error?: string; children: React.ReactNode }) {
  return (
    <View style={styles.group}>
      <Body>{text}</Body>
      {children}
      {error ? <ErrorText>{error}</ErrorText> : null}
    </View>
  );
}

function ErrorText({ children }: { children: React.ReactNode }) {
  return (
    <Text style={styles.error} accessibilityLiveRegion="polite">
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  readOnly: { gap: space.xs },
  multiline: { minHeight: 72, paddingTop: 12 },
  group: { gap: space.sm },
  total: { fontFamily: fonts.display, fontSize: 40, lineHeight: 40, color: colors.ink },
  muted: { color: colors.muted },
  error: fieldError,
});
