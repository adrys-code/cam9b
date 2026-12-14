import { StyleSheet, Switch, Text, View } from 'react-native';

import { colors, fonts } from '@/theme/tokens';

export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.ink, false: colors.placeholder }}
        thumbColor={value ? colors.mustard : colors.paperRaised}
        {...({ activeThumbColor: colors.mustard } as object)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, gap: 16 },
  label: { fontFamily: fonts.body, fontSize: 16, color: colors.ink, flex: 1 },
});
