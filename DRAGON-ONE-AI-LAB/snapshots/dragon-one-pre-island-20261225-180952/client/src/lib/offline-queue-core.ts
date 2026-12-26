export type PendingOfflineOperation = {
  playerId: number;
  key: string;
  method: 'POST' | 'PATCH';
  path: string;
  body?: unknown;
  createdAt: string;
  state: 'pending' | 'rejected';
  rejection?: string;
};

export function validatePendingOperation(value: unknown): value is PendingOfflineOperation {
  if (!value || typeof value !== 'object') return false;
  const operation = value as Partial<PendingOfflineOperation>;
  return Number.isSafeInteger(operation.playerId) && (operation.playerId ?? 0) > 0 &&
    typeof operation.key === 'string' && operation.key.length >= 8 && operation.key.length <= 128 &&
    (operation.method === 'POST' || operation.method === 'PATCH') &&
    typeof operation.path === 'string' && operation.path.startsWith('/') &&
    !operation.path.startsWith('//') && !operation.path.includes('..') &&
    typeof operation.createdAt === 'string' &&
    (operation.state === 'pending' || operation.state === 'rejected');
}

export function addPendingOperation(
  operations: PendingOfflineOperation[],
  operation: PendingOfflineOperation,
): PendingOfflineOperation[] {
  if (!validatePendingOperation(operation)) throw new Error('Operação offline inválida.');
  if (operations.some(item => item.playerId === operation.playerId && item.key === operation.key)) return operations;
  return [...operations, operation].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
