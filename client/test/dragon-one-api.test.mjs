import test from 'node:test';
import assert from 'node:assert/strict';

import { ApiError } from '../src/lib/http.ts';
import { createDragonOneApi } from '../src/lib/dragon-one-api.ts';

function createApi(body = { ok: true }, { ok = true, status = 200 } = {}) {
  const calls = [];

  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return {
      ok,
      status,
      async text() {
        return JSON.stringify(body);
      },
    };
  };

  const api = createDragonOneApi({ baseUrl: 'http://api.test/api/', fetchImpl });
  return { api, calls };
}

function lastCall(calls) {
  return calls[calls.length - 1];
}

test('register envia POST /auth/register sem token', async () => {
  const { api, calls } = createApi({ mensagem: 'ok', jogador: { id: 1 } });

  const result = await api.register({ username: 'ana', email: 'ana@example.com', senha: '12345678' });

  assert.deepEqual(result, { mensagem: 'ok', jogador: { id: 1 } });
  assert.equal(calls.length, 1);
  assert.equal(lastCall(calls).url, 'http://api.test/api/auth/register');
  assert.equal(lastCall(calls).init.method, 'POST');
  assert.equal(lastCall(calls).init.headers.Authorization, undefined);
  assert.deepEqual(JSON.parse(lastCall(calls).init.body), {
    username: 'ana',
    email: 'ana@example.com',
    senha: '12345678',
  });
});

test('login envia POST /auth/login sem token', async () => {
  const { api, calls } = createApi({ token: 'jwt', jogador: { id: 1 } });

  const result = await api.login({ email: 'ana@example.com', senha: '12345678' });

  assert.equal(result.token, 'jwt');
  assert.equal(lastCall(calls).url, 'http://api.test/api/auth/login');
  assert.equal(lastCall(calls).init.method, 'POST');
  assert.equal(lastCall(calls).init.headers.Authorization, undefined);
});

test('getMe e getMyDragons usam GET autenticado', async () => {
  const { api, calls } = createApi();

  await api.getMe('token-1');
  assert.equal(lastCall(calls).url, 'http://api.test/api/players/me');
  assert.equal(lastCall(calls).init.method, 'GET');
  assert.equal(lastCall(calls).init.headers.Authorization, 'Bearer token-1');

  await api.getMyDragons('token-1');
  assert.equal(lastCall(calls).url, 'http://api.test/api/players/my-dragons');
  assert.equal(lastCall(calls).init.method, 'GET');
  assert.equal(lastCall(calls).init.headers.Authorization, 'Bearer token-1');
});

test('trainDragon e feedDragon usam POST sem corpo', async () => {
  const { api, calls } = createApi();

  await api.trainDragon('token-1', 7);
  assert.equal(lastCall(calls).url, 'http://api.test/api/players/my-dragons/7/train');
  assert.equal(lastCall(calls).init.method, 'POST');
  assert.equal(lastCall(calls).init.body, undefined);
  assert.equal(lastCall(calls).init.headers['Content-Type'], undefined);

  await api.feedDragon('token-1', 7);
  assert.equal(lastCall(calls).url, 'http://api.test/api/players/my-dragons/7/feed');
  assert.equal(lastCall(calls).init.method, 'POST');
  assert.equal(lastCall(calls).init.headers.Authorization, 'Bearer token-1');
});

test('getResources e getIsland usam GET autenticado', async () => {
  const { api, calls } = createApi();

  await api.getResources('token-1');
  assert.equal(lastCall(calls).url, 'http://api.test/api/players/resources');

  await api.getIsland('token-1');
  assert.equal(lastCall(calls).url, 'http://api.test/api/players/island');
});

test('assignDragonHabitat envia PATCH com habitatId', async () => {
  const { api, calls } = createApi();

  await api.assignDragonHabitat('token-1', { dragonId: 4, habitatId: 2 });
  assert.equal(lastCall(calls).url, 'http://api.test/api/players/my-dragons/4/habitat');
  assert.equal(lastCall(calls).init.method, 'PATCH');
  assert.deepEqual(JSON.parse(lastCall(calls).init.body), { habitatId: 2 });
  assert.equal(lastCall(calls).init.headers.Authorization, 'Bearer token-1');

  await api.assignDragonHabitat('token-1', { dragonId: 4, habitatId: null });
  assert.deepEqual(JSON.parse(lastCall(calls).init.body), { habitatId: null });
});

test('endpoints de reprodução e ovos usam caminhos e métodos corretos', async () => {
  const { api, calls } = createApi();

  await api.getBreedingSessions('token-1');
  assert.equal(lastCall(calls).url, 'http://api.test/api/breeding');
  assert.equal(lastCall(calls).init.method, 'GET');

  await api.getEggs('token-1');
  assert.equal(lastCall(calls).url, 'http://api.test/api/breeding/eggs');
  assert.equal(lastCall(calls).init.method, 'GET');

  await api.getRecipes('token-1');
  assert.equal(lastCall(calls).url, 'http://api.test/api/breeding/recipes');
  assert.equal(lastCall(calls).init.method, 'GET');

  await api.startBreeding('token-1', { parent1Id: 1, parent2Id: 2 });
  assert.equal(lastCall(calls).url, 'http://api.test/api/breeding/start');
  assert.equal(lastCall(calls).init.method, 'POST');
  assert.deepEqual(JSON.parse(lastCall(calls).init.body), { parent1Id: 1, parent2Id: 2 });

  await api.completeBreeding('token-1', 5);
  assert.equal(lastCall(calls).url, 'http://api.test/api/breeding/5/complete');
  assert.equal(lastCall(calls).init.method, 'POST');

  await api.cancelBreeding('token-1', 5);
  assert.equal(lastCall(calls).url, 'http://api.test/api/breeding/5/cancel');
  assert.equal(lastCall(calls).init.method, 'POST');

  await api.hatchEgg('token-1', 9);
  assert.equal(lastCall(calls).url, 'http://api.test/api/breeding/eggs/9/hatch');
  assert.equal(lastCall(calls).init.method, 'POST');
  assert.equal(lastCall(calls).init.headers.Authorization, 'Bearer token-1');
});

test('propaga mensagem de erro do backend como ApiError', async () => {
  const { api } = createApi({ mensagem: 'Os dois dragões precisam estar no nível 4 ou superior.' }, { ok: false, status: 400 });

  await assert.rejects(
    () => api.startBreeding('token-1', { parent1Id: 1, parent2Id: 2 }),
    (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 400);
      assert.equal(error.message, 'Os dois dragões precisam estar no nível 4 ou superior.');
      return true;
    },
  );
});
