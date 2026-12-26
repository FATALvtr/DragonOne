import { StyleSheet, Text, View } from 'react-native';

import { DragonColors } from '@/constants/dragon-theme';

export function StatChip({
  label,
  value,
  accentColor = DragonColors.gold,
}: {
  label: string;
  value: string;
  accentColor?: string;
}) {
  return (
    <View style={styles.chip}>
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[styles.value, { color: accentColor }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flex: 1,
    minWidth: 92,
    backgroundColor: DragonColors.surface,
    borderColor: DragonColors.border,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 2,
  },
  label: {
    color: DragonColors.textDim,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  value: {
    fontSize: 18,
    fontWeight: '800',
  },
});
