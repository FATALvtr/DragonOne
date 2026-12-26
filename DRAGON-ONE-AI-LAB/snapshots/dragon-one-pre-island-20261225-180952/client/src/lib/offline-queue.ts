import { ApiError, requestJson, type FetchLike, type HttpMethod } from './http.ts';
import { addPendingOperation, type PendingOfflineOperation } from './offline-queue-core.ts';
import { readPending, writePending } from './offline-store.ts';

export function playerIdFromToken(token: string): number | null {
  try {
    const payload = token.split('.')[1];
    if (!payload || typeof globalThis.atob !== 'function') return null;
    const decoded = JSON.parse(globalThis.atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { id?: unknown };
    return Number.isSafeInteger(decoded.id) && Number(decoded.id) > 0 ? Number(decoded.id) : null;
  } catch {
    return null;
  }
}

export async function enqueueOfflineOperation(operation: PendingOfflineOperation): Promise<void> {
  const current = await readPending(operation.playerId);
  await writePending(operation.playerId, addPendingOperation(current, operation));
}

export async function listOfflineOperations(playerId: number): Promise<PendingOfflineOperation[]> {
  return readPending(playerId);
}

export async function syncOfflineOperations(
  playerId: number,
  token: string,
  apiBaseUrl: string,
  fetchImpl: FetchLike,
): Promise<void> {
  let operations = await readPending(playerId);
  for (const operation of operations) {
    if (operation.state !== 'pending') continue;
    try {
      await requestJson(fetchImpl, `${apiBaseUrl.replace(/\/+$/, '')}${operation.path}`, {
        method: operation.method as HttpMethod,
        token,
        body: operation.body,
        idempotencyKey: operation.key,
      });
      operations = operations.filter(item => item.key !== operation.key);
      await writePending(playerId, operations);
    } catch (error) {
      if (error instanceof ApiError && error.status === 0) break;
      if (error instanceof ApiError && error.status === 409 &&
        error.payload && typeof error.payload === 'object' &&
        'code' in error.payload && error.payload.code === 'IDEMPOTENCY_IN_PROGRESS') break;
      const message = error instanceof Error ? error.message : 'Operação rejeitada pelo servidor.';
      operations = operations.map(item => item.key === operation.key
        ? { ...item, state: 'rejected', rejection: message }
        : item);
      await writePending(playerId, operations);
    }
  }
}
