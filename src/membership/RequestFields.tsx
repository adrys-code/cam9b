import { useTranslation } from 'react-i18next';

import { TextField } from '@/ui/TextField';
import { Toggle } from '@/ui/Toggle';
import type { RequestFieldsInput } from './requestSchema';

type Props = {
  value: RequestFieldsInput;
  onChange: (patch: Partial<RequestFieldsInput>) => void;
  /** i18n keys, per field. */
  errors?: Partial<Record<keyof RequestFieldsInput, string | undefined>>;
};

/** Phone, federated and motivation: the membership request fields (see requestSchema). */
export function RequestFields({ value, onChange, errors }: Props) {
  const { t } = useTranslation();
  return (
    <>
      <TextField
        label={t('profile.phone')}
        value={value.phone}
        onChangeText={(phone) => onChange({ phone })}
        keyboardType="phone-pad"
        autoComplete="tel"
        error={errors?.phone && t(errors.phone)}
      />
      <Toggle label={t('profile.federated')} value={value.isFederated} onChange={(isFederated) => onChange({ isFederated })} />
      <TextField
        label={t('membership.motivation')}
        value={value.motivation}
        onChangeText={(motivation) => onChange({ motivation })}
        multiline
        style={{ minHeight: 96, paddingTop: 12 }}
        error={errors?.motivation && t(errors.motivation)}
      />
    </>
  );
}
