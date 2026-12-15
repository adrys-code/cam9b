import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { useLoader } from '@/lib/useLoader';
import { matches } from '@/material/search';
import { colors, fonts, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { SegmentedChoice } from '@/ui/Choice';
import { DateField } from '@/ui/DateField';
import { MonoLabel } from '@/ui/MonoLabel';
import { Notice } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

import {
  addMovement,
  listLinkableEvents,
  pickReceipt,
  removeReceipt,
  TreasuryError,
  updateMovement,
  type LinkableEvent,
  type MovementInput,
} from './api';
import { formatDay } from './labels';
import { MANUAL_CATEGORIES, type ManualCategory, type Movement, type MovementKind } from './ledger';
import { centsToInput, parseEuros } from './money';

/** At most seven event pills (admin filter rule): the chosen one plus the best matches. */
const MAX_EVENT_PILLS = 7;
/** Pills never wrap: long event titles are cut so the pill fits a 360 px phone. */
const MAX_PILL_TITLE = 22;
const shortTitle = (s: string) => (s.length > MAX_PILL_TITLE ? `${s.slice(0, MAX_PILL_TITLE - 1).trimEnd()}…` : s);

type Props = {
  /** The movement being edited; a new one when absent. */
  movement?: Movement;
  /** Date a new movement starts with ('YYYY-MM-DD'). */
  defaultDate: string;
  /** First day the treasury tracks ('YYYY-01-01' of its start year). */
  minDate: string;
  /** Uploads a picked receipt; returns its storage path. */
  onUploadReceipt: (date: string, file: NonNullable<Awaited<ReturnType<typeof pickReceipt>>>) => Promise<string>;
  onSaved: () => void;
  onCancel: () => void;
};

type Errors = { amount?: string; concept?: string; date?: string };

/** Add or edit an income or expense. Member fees are not offered: they come from the fee records. */
export function MovementForm({ movement, defaultDate, minDate, onUploadReceipt, onSaved, onCancel }: Props) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<MovementKind>(movement?.kind ?? 'income');
  const [date, setDate] = useState(movement?.date ?? defaultDate);
  const [amount, setAmount] = useState(movement ? centsToInput(movement.amountCents) : '');
  const [concept, setConcept] = useState(movement?.concept ?? '');
  const [category, setCategory] = useState<ManualCategory>(movement?.category ?? 'other');
  const [eventId, setEventId] = useState<string | null>(movement?.eventId ?? null);
  const [eventQuery, setEventQuery] = useState('');
  const [notes, setNotes] = useState(movement?.notes ?? '');
  const [receiptPath, setReceiptPath] = useState<string | null>(movement?.receiptPath ?? null);
  const [errors, setErrors] = useState<Errors>({});
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [busy, setBusy] = useState<'save' | 'receipt' | null>(null);
  const { data: events } = useLoader(listLinkableEvents);

  // Receipts uploaded while this form was open; any left unused on cancel or replace are removed.
  const [uploaded, setUploaded] = useState<string[]>([]);

  const all = events ?? [];
  const chosen = all.find((e) => e.id === eventId) ?? (eventId && movement?.eventTitle ? { id: eventId, title: movement.eventTitle, date: '' } : null);
  const found = eventQuery.trim() ? all.filter((e) => e.id !== eventId && matches(e.title, eventQuery)) : [];
  const list: LinkableEvent[] = [...(chosen ? [chosen] : []), ...found].slice(0, MAX_EVENT_PILLS - 1);
  const eventOptions = [
    { value: '', label: t('treasury.form.eventNone') },
    ...list.map((e) => ({ value: e.id, label: e.date ? `${shortTitle(e.title)} · ${formatDay(e.date)}` : shortTitle(e.title) })),
  ];

  const attach = async () => {
    setErrorKey(null);
    setBusy('receipt');
    try {
      const file = await pickReceipt();
      if (!file) return;
      const path = await onUploadReceipt(date, file);
      setUploaded((u) => [...u, path]);
      setReceiptPath(path);
    } catch (e) {
      setErrorKey(e instanceof TreasuryError ? e.key : 'common.error');
    } finally {
      setBusy(null);
    }
  };

  const cancel = () => {
    for (const p of uploaded) void removeReceipt(p);
    onCancel();
  };

  const save = async () => {
    const cents = parseEuros(amount);
    const next: Errors = {
      amount: cents === null || cents <= 0 ? t('treasury.form.errors.amount') : undefined,
      concept: concept.trim() ? undefined : t('treasury.form.errors.concept'),
      date: date ? undefined : t('treasury.form.errors.date'),
    };
    setErrors(next);
    if (next.amount || next.concept || next.date || cents === null) return;
    const input: MovementInput = { date, kind, amountCents: cents, concept: concept.trim(), category, eventId, notes: notes.trim(), receiptPath };
    setBusy('save');
    setErrorKey(null);
    try {
      if (movement) await updateMovement(movement.id, input);
      else await addMovement(input);
    } catch (e) {
      setErrorKey(e instanceof TreasuryError ? e.key : 'common.error');
      setBusy(null);
      return;
    }
    // Files no longer referenced: the replaced receipt and any picked then replaced again.
    const unused = [...uploaded, ...(movement?.receiptPath ? [movement.receiptPath] : [])].filter((p) => p !== receiptPath);
    for (const p of unused) void removeReceipt(p);
    setBusy(null);
    onSaved();
  };

  return (
    <Card>
      <Text accessibilityRole="header" style={styles.title}>
        {t(movement ? 'treasury.form.editTitle' : 'treasury.form.newTitle')}
      </Text>
      <SegmentedChoice
        label={t('treasury.kinds.label')}
        value={kind}
        onChange={setKind}
        options={[
          { value: 'income', label: t('treasury.kinds.income') },
          { value: 'expense', label: t('treasury.kinds.expense') },
        ]}
      />
      <DateField label={t('treasury.form.date')} value={date} onChange={setDate} min={minDate} error={errors.date} />
      <TextField label={t('treasury.form.amount')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" error={errors.amount} />
      <TextField label={t('treasury.form.concept')} value={concept} onChangeText={setConcept} maxLength={200} error={errors.concept} />
      <SegmentedChoice
        label={t('treasury.form.category')}
        value={category}
        onChange={setCategory}
        options={MANUAL_CATEGORIES.map((c) => ({ value: c, label: t(`treasury.categories.${c}`) }))}
      />
      <MonoLabel tone="muted" size={11}>
        {t('treasury.form.feesHint')}
      </MonoLabel>
      <View style={styles.group}>
        <TextField label={t('treasury.form.eventSearch')} value={eventQuery} onChangeText={setEventQuery} />
        <SegmentedChoice label={t('treasury.form.event')} value={eventId ?? ''} onChange={(v) => setEventId(v || null)} options={eventOptions} />
      </View>
      <TextField label={t('treasury.form.notes')} value={notes} onChangeText={setNotes} multiline maxLength={2000} style={styles.notes} />
      <View style={styles.group}>
        <MonoLabel size={11}>{t('treasury.form.receipt')}</MonoLabel>
        {receiptPath ? <Notice>{t('treasury.form.attached')}</Notice> : null}
        <View style={styles.buttons}>
          <Button
            label={t(receiptPath ? 'treasury.form.replace' : 'treasury.form.attach')}
            variant="outline"
            compact
            onPress={attach}
            loading={busy === 'receipt'}
            disabled={busy !== null}
          />
          {receiptPath ? (
            <Button label={t('treasury.form.removeReceipt')} variant="ghost" compact onPress={() => setReceiptPath(null)} disabled={busy !== null} />
          ) : null}
        </View>
      </View>
      {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
      <View style={styles.buttons}>
        <Button label={t('treasury.form.save')} onPress={save} loading={busy === 'save'} disabled={busy === 'receipt'} />
        <Button label={t('treasury.form.cancel')} variant="ghost" onPress={cancel} disabled={busy !== null} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.condensed, fontSize: 22, textTransform: 'uppercase', color: colors.ink },
  group: { gap: space.sm },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  notes: Platform.select({ default: { minHeight: 80, textAlignVertical: 'top' } }),
});
