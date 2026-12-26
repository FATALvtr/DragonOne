import { SessionStorageError } from './session-storage-error.ts';

const SESSION_STORAGE_KEY = 'dragon-one.session';

type WebStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

function getStorage(): WebStorage | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    const storage = (window as unknown as { localStorage?: WebStorage }).localStorage;
    return storage ?? null;
  } catch {
    return null;
  }
}

export async function readStoredSession(): Promise<string | null> {
  if (typeof window === 'undefined') {
    return null;
  }

  const storage = getStorage();

  if (!storage) {
    throw new SessionStorageError('read');
  }

  try {
    return storage.getItem(SESSION_STORAGE_KEY);
  } catch (error) {
    throw new SessionStorageError('read', error);
  }
}

export async function writeStoredSession(value: string): Promise<void> {
  const storage = getStorage();

  if (!storage) {
    throw new SessionStorageError('write');
  }

  try {
    storage.setItem(SESSION_STORAGE_KEY, value);
  } catch (error) {
    throw new SessionStorageError('write', error);
  }
}

export async function clearStoredSession(): Promise<void> {
  const storage = getStorage();

  if (!storage) {
    throw new SessionStorageError('clear');
  }

  try {
    storage.removeItem(SESSION_STORAGE_KEY);
  } catch (error) {
    throw new SessionStorageError('clear', error);
  }
}
