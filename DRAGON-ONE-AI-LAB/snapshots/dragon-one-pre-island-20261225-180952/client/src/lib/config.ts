import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { resolveApiBaseUrl } from './api-url.ts';

export const API_BASE_URL = resolveApiBaseUrl({
  envUrl: process.env.EXPO_PUBLIC_API_URL,
  platform: Platform.OS,
  hostUri: Constants.expoConfig?.hostUri,
});
