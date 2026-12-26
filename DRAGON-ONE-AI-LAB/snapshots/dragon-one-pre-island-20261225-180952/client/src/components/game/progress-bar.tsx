import { StyleSheet, View } from 'react-native';

import { DragonColors } from '@/constants/dragon-theme';

export function ProgressBar({
  value,
  height = 8,
  color = DragonColors.gold,
}: {
  value: number;
  height?: number;
  color?: string;
}) {
  const clamped = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  const percentage = Math.round(clamped * 100);

  return (
    <View
      style={[styles.track, { height, borderRadius: height / 2 }]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: percentage }}
    >
      <View
        style={[
          styles.fill,
          { width: `${percentage}%`, backgroundColor: color, borderRadius: height / 2 },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    backgroundColor: DragonColors.border,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
  },
});
