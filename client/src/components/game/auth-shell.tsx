import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DragonColors } from '@/constants/dragon-theme';

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
      <StatusBar style="light" />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.inner}>
            <View style={styles.brand}>
              <Text style={styles.brandName}>DRAGON ONE</Text>
              <Text style={styles.brandTagline}>SEU MUNDO. SEUS DRAGÕES.</Text>
            </View>
            <View style={styles.card}>
              <Text style={styles.title} accessibilityRole="header">
                {title}
              </Text>
              <Text style={styles.subtitle}>{subtitle}</Text>
              {children}
            </View>
            {footer ? <View style={styles.footer}>{footer}</View> : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: DragonColors.background,
  },
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 28,
  },
  inner: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    gap: 20,
  },
  brand: {
    alignItems: 'center',
    gap: 4,
  },
  brandName: {
    color: DragonColors.gold,
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: 4,
  },
  brandTagline: {
    color: DragonColors.textDim,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 2.4,
  },
  card: {
    backgroundColor: DragonColors.surface,
    borderColor: DragonColors.border,
    borderWidth: 1,
    borderRadius: 20,
    padding: 22,
    gap: 16,
  },
  title: {
    color: DragonColors.text,
    fontSize: 24,
    fontWeight: '800',
  },
  subtitle: {
    color: DragonColors.textMuted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: -8,
  },
  footer: {
    alignItems: 'center',
  },
});
