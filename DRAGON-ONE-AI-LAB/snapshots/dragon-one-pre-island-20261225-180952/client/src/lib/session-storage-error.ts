export type SessionStorageOperation = 'read' | 'write' | 'clear';

const MESSAGES: Record<SessionStorageOperation, string> = {
  read: 'Não foi possível ler a sessão salva neste dispositivo.',
  write: 'Não foi possível salvar a sessão neste dispositivo. Tente novamente.',
  clear: 'Não foi possível remover a sessão salva neste dispositivo.',
};

export class SessionStorageError extends Error {
  readonly operation: SessionStorageOperation;
  readonly originalError: unknown;

  constructor(operation: SessionStorageOperation, originalError?: unknown) {
    super(MESSAGES[operation]);
    this.name = 'SessionStorageError';
    this.operation = operation;
    this.originalError = originalError;
  }
}
