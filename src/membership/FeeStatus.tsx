import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { colors, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Body } from '@/ui/Text';

import { FeeForm } from './FeeForm';
import { madridDate } from './fees';

/** One member's fee for a year on the admin's member page, with mark (date + note) / unmark. */
export function FeeStatus({
  year,
  paidOn,
  note,
  onMark,
  onUnmark,
}: {
  year: number;
  paidOn: string | null;
  note: string | null;
  onMark: (v: { paidOn: string; note: string }) => void;
  onUnmark: () => void;
}) {
  const { t } = useTranslation();
  // The default date is taken when the form opens (an event), never during render.
  const [formDate, setFormDate] = useState<string | null>(null);
  const status = t(paidOn ? 'membership.fees.paid' : 'membership.fees.pending');

  return (
    <View style={styles.wrap}>
      <Body style={{ color: paidOn ? colors.success : colors.accentText }}>
        {`${t('membership.fees.title', { year })}: ${status}`}
      </Body>
      {paidOn ? (
        <Body style={{ color: colors.sub }}>{[t('membership.fees.paidOnDate', { date: paidOn }), note].filter(Boolean).join(' · ')}</Body>
      ) : null}
      {formDate !== null ? (
        <FeeForm
          initialDate={formDate}
          onCancel={() => setFormDate(null)}
          onSubmit={(v) => {
            setFormDate(null);
            onMark(v);
          }}
        />
      ) : (
        <View style={styles.actions}>
          {paidOn ? (
            <Button label={t('membership.fees.unmark')} variant="ghost" onPress={onUnmark} />
          ) : (
            <Button label={t('membership.fees.markPaid')} variant="accent" onPress={() => setFormDate(madridDate(Date.now()))} />
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  actions: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
});
