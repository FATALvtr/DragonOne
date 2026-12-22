import test from 'node:test';
import assert from 'node:assert/strict';

import { SessionStorageError } from '../src/lib/session-storage-error.ts';

test('SessionStorageError expõe operação, mensagem e causa original', () => {
  const cause = new Error('storage indisponível');
  const error = new SessionStorageError('write', cause);

  assert.ok(error instanceof Error);
  assert.equal(error.name, 'SessionStorageError');
  assert.equal(error.operation, 'write');
  assert.equal(error.originalError, cause);
  assert.equal(error.message, 'Não foi possível salvar a sessão neste dispositivo. Tente novamente.');
});

test('SessionStorageError tem mensagens específicas por operação', () => {
  assert.equal(
    new SessionStorageError('read').message,
    'Não foi possível ler a sessão salva neste dispositivo.',
  );
  assert.equal(
    new SessionStorageError('clear').message,
    'Não foi possível remover a sessão salva neste dispositivo.',
  );
});
