import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/theme/tokens';

import { Button } from '@/ui/Button';
import { CheckChip } from '@/ui/CheckChip';
import { MonoLabel } from '@/ui/MonoLabel';
import { TextField } from '@/ui/TextField';

import { addCustomGear, GEAR_GROUPS, gearToken, isCatalogToken, parseGear, serializeGear, sortedGearKeys, toggleGear } from './gearCatalog';

/**
 * "Què cal portar" in the event form: catalog chips by group plus custom items. `value` is the
 * stored text (one item per line, catalog items as @key); chips are alphabetical in the reader's
 * language, the stored list keeps the pick order.
 */
export function GearPicker({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const { t, i18n } = useTranslation();
  const [draft, setDraft] = useState('');
  const items = parseGear(value);
  const custom = items.filter((i) => !isCatalogToken(i));
  const set = (next: string[]) => onChange(serializeGear(next));
  const add = () => {
    set(addCustomGear(items, draft));
    setDraft('');
  };

  return (
    <View style={styles.wrap}>
      <MonoLabel size={11}>{label}</MonoLabel>
      {GEAR_GROUPS.map((g) => (
        <View key={g.key} style={styles.group}>
          <Text accessibilityRole="header" style={styles.groupTitle}>
            {t(`events.gearCatalog.groups.${g.key}`)}
          </Text>
          <View style={styles.row}>
            {sortedGearKeys(g.items, t, i18n.language).map((k) => {
              const token = gearToken(k);
              return (
                <CheckChip
                  key={k}
                  label={t(`events.gearCatalog.items.${k}`)}
                  checked={items.includes(token)}
                  onPress={() => set(toggleGear(items, token))}
                />
              );
            })}
          </View>
        </View>
      ))}
      {custom.length ? (
        <View style={styles.row}>
          {custom.map((c) => (
            <CheckChip key={c} label={c} onRemove={() => set(items.filter((i) => i !== c))} removeLabel={t('events.form.gearRemove', { item: c })} />
          ))}
        </View>
      ) : null}
      <View style={styles.custom}>
        <View style={styles.customField}>
          <TextField label={t('events.form.gearCustom')} placeholder={t('events.form.gearCustomHint')} value={draft} onChangeText={setDraft} onSubmitEditing={add} />
        </View>
        <Button label={t('events.form.gearAdd')} variant="outline" compact style={styles.addButton} onPress={add} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  group: { gap: 8 },
  groupTitle: { fontFamily: fonts.bodySemiBold, fontSize: 15, lineHeight: 20, color: colors.ink },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  custom: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 8 },
  customField: { flexBasis: 220, flexGrow: 1, minWidth: 0 },
  addButton: { minHeight: 50 },
});
