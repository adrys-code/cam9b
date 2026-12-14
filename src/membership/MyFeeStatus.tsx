import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { useNowYear } from '@/events/useNowYear';
import { useLoader } from '@/lib/useLoader';
import { colors } from '@/theme/tokens';
import { Body } from '@/ui/Text';

import { formatEuros, getMyFee, type MyFee } from './fees';

/** "Quota 2026 (40 €): pagada / pendent" for the signed-in member. Nothing while pre-rendering. */
export function MyFeeStatus({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const year = useNowYear();
  const fetcher = useCallback(
    (): Promise<MyFee | null> => (year === undefined ? Promise.resolve(null) : getMyFee(userId, year)),
    [userId, year],
  );
  const { data: fee } = useLoader(fetcher);
  if (!fee) return null;
  const title =
    fee.amountCents === null
      ? t('membership.fees.title', { year: fee.year })
      : t('membership.fees.titleAmount', { year: fee.year, amount: formatEuros(fee.amountCents) });
  const status = t(fee.paidOn ? 'membership.fees.paid' : 'membership.fees.pending');
  return <Body style={{ color: fee.paidOn ? colors.success : colors.accentText }}>{`${title}: ${status}`}</Body>;
}
