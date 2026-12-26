import test from 'node:test';
import assert from 'node:assert/strict';

import { createDragonOneApi } from '../src/lib/dragon-one-api.ts';
import { listOfflineOperations, syncOfflineOperations } from '../src/lib/offline-queue.ts';
import { OfflineQueuedError } from '../src/lib/offline-queued-error.ts';

const values = new Map();
globalThis.localStorage = {
  getItem(key) { return values.get(key) ?? null; },
  setItem(key, value) { values.set(key, value); },
  removeItem(key) { values.delete(key); },
};

const token = `header.${Buffer.from(JSON.stringify({ id: 77 })).toString('base64url')}.signature`;

test('salva mutação offline sem salvar token e mantém chave para retry', async () => {
  values.clear();
  const api = createDragonOneApi({
    baseUrl: 'https://api.test/api',
    fetchImpl: async () => { throw new TypeError('offline'); },
  });

  await assert.rejects(
    () => api.startBreeding(token, { parent1Id: 10, parent2Id: 11 }, 'offline-op-0001'),
    error => error instanceof OfflineQueuedError && error.operationKey === 'offline-op-0001',
  );
  const operations = await listOfflineOperations(77);
  assert.equal(operations.length, 1);
  assert.equal(operations[0].path, '/breeding/start');
  assert.equal(operations[0].key, 'offline-op-0001');
  assert.equal(operations[0].state, 'pending');
  assert.equal(JSON.stringify(operations).includes(token), false);
});

test('sincroniza fila em ordem e envia a mesma chave ao servidor', async () => {
  values.clear();
  const calls = [];
  await assert.rejects(
    () => createDragonOneApi({
      baseUrl: 'https://api.test/api',
      fetchImpl: async () => { throw new TypeError('offline'); },
    }).trainDragon(token, 10, 'offline-op-0002'),
    OfflineQueuedError,
  );

  await syncOfflineOperations(77, token, 'https://api.test/api', async (url, init) => {
    calls.push({ url, init });
    return { ok: true, status: 200, async text() { return '{"ok":true}'; } };
  });
  assert.equal(calls[0].init.headers['Idempotency-Key'], 'offline-op-0002');
  assert.deepEqual(await listOfflineOperations(77), []);
});

test('preserva operação pendente quando a rede segue indisponível', async () => {
  values.clear();
  const offlineApi = createDragonOneApi({
    baseUrl: 'https://api.test/api',
    fetchImpl: async () => { throw new TypeError('offline'); },
  });
  await assert.rejects(() => offlineApi.hatchEgg(token, 20, 'offline-op-0003'), OfflineQueuedError);
  await syncOfflineOperations(77, token, 'https://api.test/api', async () => { throw new TypeError('offline'); });
  assert.equal((await listOfflineOperations(77)).length, 1);
});

test('mantém pendente uma chave que o servidor ainda está reconciliando', async () => {
  values.clear();
  const offlineApi = createDragonOneApi({
    baseUrl: 'https://api.test/api',
    fetchImpl: async () => { throw new TypeError('offline'); },
  });
  await assert.rejects(() => offlineApi.trainDragon(token, 22, 'offline-op-0004'), OfflineQueuedError);
  await syncOfflineOperations(77, token, 'https://api.test/api', async () => ({
    ok: false,
    status: 409,
    async text() { return JSON.stringify({ code: 'IDEMPOTENCY_IN_PROGRESS', mensagem: 'pendente' }); },
  }));
  const [operation] = await listOfflineOperations(77);
  assert.equal(operation.state, 'pending');
});
