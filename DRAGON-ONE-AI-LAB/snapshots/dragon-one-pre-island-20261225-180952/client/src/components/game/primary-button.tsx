import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { DragonColors } from '@/constants/dragon-theme';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

type PrimaryButtonProps = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  testID?: string;
};

const VARIANT_STYLES: Record<ButtonVariant, { backgroundColor: string; borderColor: string; textColor: string }> = {
  primary: { backgroundColor: DragonColors.gold, borderColor: DragonColors.gold, textColor: DragonColors.background },
  secondary: { backgroundColor: DragonColors.surfaceRaised, borderColor: DragonColors.borderStrong, textColor: DragonColors.text },
  danger: { backgroundColor: DragonColors.dangerSurface, borderColor: DragonColors.dangerBorder, textColor: DragonColors.danger },
  ghost: { backgroundColor: 'transparent', borderColor: 'transparent', textColor: DragonColors.gold },
};

export function PrimaryButton({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  fullWidth = false,
  testID,
}: PrimaryButtonProps) {
  const palette = VARIANT_STYLES[variant];
  const isDisabled = disabled || loading;

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.button,
        size === 'sm' ? styles.buttonSmall : styles.buttonMedium,
        fullWidth ? styles.fullWidth : null,
        { backgroundColor: palette.backgroundColor, borderColor: palette.borderColor },
        pressed && !isDisabled ? styles.pressed : null,
        isDisabled ? styles.disabled : null,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={palette.textColor} size="small" />
      ) : (
        <Text
          style={[
            styles.label,
            size === 'sm' ? styles.labelSmall : styles.labelMedium,
            { color: palette.textColor },
          ]}
          numberOfLines={1}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
  },
  buttonMedium: {
    minHeight: 48,
    paddingHorizontal: 20,
  },
  buttonSmall: {
    minHeight: 38,
    paddingHorizontal: 14,
  },
  fullWidth: {
    alignSelf: 'stretch',
  },
  pressed: {
    opacity: 0.8,
  },
  disabled: {
    opacity: 0.45,
  },
  label: {
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  labelMedium: {
    fontSize: 14,
  },
  labelSmall: {
    fontSize: 12,
  },
});
