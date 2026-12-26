import { StyleSheet, Text, View } from 'react-native';

import { getElementVisual } from '@/constants/dragon-theme';

export function DragonVisual({
  element,
  size = 88,
}: {
  element: string | null | undefined;
  size?: number;
}) {
  const visual = getElementVisual(element);

  return (
    <View
      accessible={false}
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius: size * 0.28,
          borderColor: `${visual.color}66`,
        },
      ]}
    >
      <Text style={{ fontSize: size * 0.48, lineHeight: size * 0.62 }}>{visual.emoji}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#25373C',
    borderWidth: 1,
  },
});
