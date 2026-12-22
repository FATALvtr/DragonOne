import { useEffect } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DragonColors } from '@/constants/dragon-theme';
import { AuthProvider, useAuth } from '@/context/auth-context';

if (Platform.OS !== 'web') {
  void SplashScreen.preventAutoHideAsync().catch(() => undefined);
}

function RootNavigator() {
  const { status } = useAuth();

  useEffect(() => {
    if (status !== 'loading' && Platform.OS !== 'web') {
      void SplashScreen.hideAsync();
    }
  }, [status]);

  if (status === 'loading') {
    return (
      <View style={styles.loading}>
        <StatusBar style="light" />
        <Text style={styles.brand}>DRAGON ONE</Text>
        <ActivityIndicator color={DragonColors.gold} />
        <Text style={styles.loadingText}>Preparando seu mundo...</Text>
      </View>
    );
  }

  const isAuthenticated = status === 'authenticated';

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: DragonColors.background },
      }}
    >
      <Stack.Protected guard={isAuthenticated}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!isAuthenticated}>
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="sign-up" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <RootNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    backgroundColor: DragonColors.background,
  },
  brand: {
    color: DragonColors.gold,
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: 4,
  },
  loadingText: {
    color: DragonColors.textMuted,
    fontSize: 13,
  },
});
