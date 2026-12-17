import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatCents } from '@/treasury/money';
import { space } from '@/theme/tokens';
import { SegmentedChoice } from '@/ui/Choice';

import { FEDERATIONS, LICENCE_CODES, priceOf, type Catalogue, type Federation, type LicenceCode } from './licences';
import type { MemberFormInput, YesNo } from './memberForm';
import { ErrorText, Question } from './FormBits';

type Choice = Pick<MemberFormInput, 'federate' | 'federation' | 'code'>;

const yesNoValue = (v: YesNo): 'yes' | 'no' | '' => (v === null ? '' : v ? 'yes' : 'no');

/**
 * «Et vols federar?», then the federation and the type with each one's total for the year. The
 * membership request (MemberFormFields) and the profile's Quota tab (LicenceSection).
 */
export function LicencePicker({
  value,
  onChange,
  catalogue,
  errors,
}: {
  value: Choice;
  onChange: (patch: Partial<Choice>) => void;
  /** The year's prices; null: the types without amounts. */
  catalogue: Catalogue | null;
  /** Translated messages. */
  errors?: { federate?: string; code?: string };
}) {
  const { t } = useTranslation();
  const req = (label: string) => `${label} *`;
  return (
    <>
      <Question text={req(t('memberForm.federate'))} error={errors?.federate}>
        <SegmentedChoice
          label={t('memberForm.federate')}
          hideLabel
          value={yesNoValue(value.federate)}
          onChange={(v) => onChange({ federate: v === 'yes' })}
          options={[
            { value: 'yes' as const, label: t('common.yes') },
            { value: 'no' as const, label: t('common.no') },
          ]}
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
          {errors?.code ? <ErrorText>{errors.code}</ErrorText> : null}
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({ group: { gap: space.sm } });
