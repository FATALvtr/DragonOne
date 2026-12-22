import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { DragonColors } from '@/constants/dragon-theme';
import { PrimaryButton } from './primary-button';

export function LoadingState({ label = 'Carregando...' }: { label?: string }) {
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={DragonColors.gold} />
      <Text style={styles.loadingText}>{label}</Text>
    </View>
  );
}

export function ErrorBanner({
  message,
  onRetry,
  retryLabel = 'TENTAR NOVAMENTE',
}: {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <View style={styles.errorBanner} accessibilityRole="alert">
      <Text style={styles.errorTitle}>Algo saiu do caminho</Text>
      <Text style={styles.errorText}>{message}</Text>
      {onRetry ? (
        <PrimaryButton label={retryLabel} onPress={onRetry} variant="secondary" fullWidth />
      ) : null}
    </View>
  );
}

export function EmptyState({
  title,
  description,
  icon = '🐉',
}: {
  title: string;
  description: string;
  icon?: string;
}) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyIcon}>{icon}</Text>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{description}</Text>
    </View>
  );
}

const MESSAGE_TONES = {
  success: {
    backgroundColor: DragonColors.successSurface,
    borderColor: DragonColors.successBorder,
    color: DragonColors.success,
  },
  error: {
    backgroundColor: DragonColors.dangerSurface,
    borderColor: DragonColors.dangerBorder,
    color: DragonColors.danger,
  },
  info: {
    backgroundColor: DragonColors.infoSurface,
    borderColor: DragonColors.infoBorder,
    color: DragonColors.info,
  },
} as const;

export function InlineMessage({
  tone,
  message,
}: {
  tone: 'success' | 'error' | 'info';
  message: string;
}) {
  const palette = MESSAGE_TONES[tone];

  return (
    <View
      style={[
        styles.inlineMessage,
        { backgroundColor: palette.backgroundColor, borderColor: palette.borderColor },
      ]}
      accessibilityRole={tone === 'error' ? 'alert' : 'text'}
      accessibilityLiveRegion="polite"
    >
      <Text style={[styles.inlineMessageText, { color: palette.color }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  loading: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 36,
  },
  loadingText: {
    color: DragonColors.textMuted,
    fontSize: 13,
  },
  errorBanner: {
    backgroundColor: DragonColors.dangerSurface,
    borderColor: DragonColors.dangerBorder,
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 8,
  },
  errorTitle: {
    color: DragonColors.danger,
    fontSize: 15,
    fontWeight: '700',
  },
  errorText: {
    color: DragonColors.text,
    fontSize: 14,
    lineHeight: 20,
  },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: DragonColors.surface,
    borderColor: DragonColors.border,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 32,
    paddingHorizontal: 20,
  },
  emptyIcon: {
    fontSize: 32,
  },
  emptyTitle: {
    color: DragonColors.text,
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyText: {
    color: DragonColors.textMuted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  inlineMessage: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  inlineMessageText: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
});
