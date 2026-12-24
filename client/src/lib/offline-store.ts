import type { PendingOfflineOperation } from './offline-queue-core.ts';

function key(playerId: number) {
  return `dragon-one.offline.v1.${playerId}`;
}

export async function readPending(playerId: number): Promise<PendingOfflineOperation[]> {
  try {
    if (globalThis.localStorage) {
      const raw = globalThis.localStorage.getItem(key(playerId));
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? parsed as PendingOfflineOperation[] : [];
    }
    const storage = await import('expo-secure-store');
    const raw = await storage.getItemAsync(key(playerId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed as PendingOfflineOperation[] : [];
  } catch {
    return [];
  }
}

export async function writePending(playerId: number, operations: PendingOfflineOperation[]): Promise<void> {
  try {
    if (globalThis.localStorage) {
      if (operations.length) globalThis.localStorage.setItem(key(playerId), JSON.stringify(operations));
      else globalThis.localStorage.removeItem(key(playerId));
      return;
    }
    const storage = await import('expo-secure-store');
    if (operations.length) await storage.setItemAsync(key(playerId), JSON.stringify(operations));
    else await storage.deleteItemAsync(key(playerId));
  } catch (error) {
    throw new Error('Não foi possível persistir a fila offline.', { cause: error });
  }
}
