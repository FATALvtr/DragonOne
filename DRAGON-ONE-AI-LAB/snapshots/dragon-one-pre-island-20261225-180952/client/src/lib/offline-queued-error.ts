export class OfflineQueuedError extends Error {
  readonly operationKey: string;

  constructor(operationKey: string) {
    super('Sem conexão. A ação foi salva e ficará pendente até sincronizar com o servidor.');
    this.name = 'OfflineQueuedError';
    this.operationKey = operationKey;
  }
}

export function isOfflineQueuedError(error: unknown): error is OfflineQueuedError {
  return error instanceof OfflineQueuedError;
}
