import * as SecureStore from 'expo-secure-store';

import { SessionStorageError } from './session-storage-error.ts';

const SESSION_STORAGE_KEY = 'dragon-one.session';

export async function readStoredSession(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(SESSION_STORAGE_KEY);
  } catch (error) {
    throw new SessionStorageError('read', error);
  }
}

export async function writeStoredSession(value: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(SESSION_STORAGE_KEY, value);
  } catch (error) {
    throw new SessionStorageError('write', error);
  }
}

export async function clearStoredSession(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(SESSION_STORAGE_KEY);
  } catch (error) {
    throw new SessionStorageError('clear', error);
  }
}
