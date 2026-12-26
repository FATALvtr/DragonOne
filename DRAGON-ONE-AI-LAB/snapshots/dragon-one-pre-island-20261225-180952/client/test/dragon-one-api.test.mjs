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
  assert.equal(lastCall(calls).url, 'http://api.test/api/players/my-dragons?worldKey=normal');
  assert.equal(lastCall(calls).init.method, 'GET');
  assert.equal(lastCall(calls).init.headers.Authorization, 'Bearer token-1');
});

test('admin carrega e salva receitas por mundo com chave de idempotência', async () => {
  const { api, calls } = createApi({ recipes: [] });
  await api.getAdminBreedingRecipes('admin-token', 'sky.world');
  assert.equal(lastCall(calls).url, 'http://api.test/api/admin/worlds/sky.world/breeding-recipes');
  assert.equal(lastCall(calls).init.headers.Authorization, 'Bearer admin-token');
  await api.saveAdminBreedingRecipe('admin-token', 'sky.world', 'parents.one', {
    parent1DragonId: 1, parent2DragonId: 2, breedingSeconds: 10, incubationSeconds: 20, enabled: true,
    results: [{ dragonId: 3, weight: 1, enabled: true }],
  }, 'recipe-write-key');
  assert.equal(lastCall(calls).url, 'http://api.test/api/admin/worlds/sky.world/breeding-recipes/parents.one');
  assert.equal(lastCall(calls).init.method, 'PUT');
  assert.equal(lastCall(calls).init.headers['Idempotency-Key'], 'recipe-write-key');
  assert.equal(JSON.parse(lastCall(calls).init.body).incubationSeconds, 20);
});

test('coleta produção de uma construção com mundo e ilha explícitos', async () => {
  const { api, calls } = createApi({ production: { amount: 4, itemName: 'gold' } });
  await api.collectBuildingProduction('player-token', 'normal', 8, 13, 'collect-operation');
  assert.equal(lastCall(calls).url, 'http://api.test/api/worlds/normal/islands/8/buildings/13/collect');
  assert.equal(lastCall(calls).init.method, 'POST');
  assert.equal(lastCall(calls).init.headers.Authorization, 'Bearer player-token');
  assert.equal(lastCall(calls).init.headers['Idempotency-Key'], 'collect-operation');
});

test('carrega regras e aplica evolução de dragão com chave idempotente', async () => {
  const { api, calls } = createApi({ rules: [] });
  await api.getAdminEvolutionRules('admin-token', 'normal');
  assert.equal(lastCall(calls).url, 'http://api.test/api/admin/worlds/normal/evolution-rules');
  await api.saveAdminEvolutionRule('admin-token', 'normal', 'form.upgrade', {
    inputDragonId: 1, outputDragonId: 2, minLevel: 3, minExperience: 5, resultLevel: 1,
    resultExperience: 0, cost: { coins: 10 }, requirements: { buildingKeys: [] }, enabled: true,
  }, 'evolution-admin-key');
  assert.equal(lastCall(calls).init.headers['Idempotency-Key'], 'evolution-admin-key');
  await api.getEvolutionOptions('player-token', 'normal');
  assert.equal(lastCall(calls).url, 'http://api.test/api/players/evolutions?worldKey=normal');
  await api.evolveDragon('player-token', 9, 'normal', 'form.upgrade', 'evolution-player-key');
  assert.equal(lastCall(calls).url, 'http://api.test/api/players/my-dragons/9/evolve');
  assert.equal(lastCall(calls).init.headers['Idempotency-Key'], 'evolution-player-key');
  assert.deepEqual(JSON.parse(lastCall(calls).init.body), { worldKey: 'normal', ruleKey: 'form.upgrade' });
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

test('mutação autenticada preserva a chave para retry idempotente', async () => {
  const { api, calls } = createApi();
  await api.trainDragon('token-1', 7, 'stable-operation-key');
  assert.equal(lastCall(calls).init.headers['Idempotency-Key'], 'stable-operation-key');
});

test('getResources e getIsland usam GET autenticado', async () => {
  const { api, calls } = createApi();

  await api.getResources('token-1');
  assert.equal(lastCall(calls).url, 'http://api.test/api/players/resources?worldKey=normal');
  await api.getResources('token-1', 'ancient');
  assert.equal(lastCall(calls).url, 'http://api.test/api/players/resources?worldKey=ancient');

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

test('assignWorldHabitat envia PATCH no escopo do mundo e mantém idempotência', async () => {
  const { api, calls } = createApi();
  await api.assignWorldHabitat('token-1', 'normal', { dragonId: 17, habitatId: 9 }, 'world-habitat-key');
  assert.equal(lastCall(calls).url, 'http://api.test/api/worlds/normal/dragons/17/habitat');
  assert.equal(lastCall(calls).init.method, 'PATCH');
  assert.equal(lastCall(calls).init.headers['Idempotency-Key'], 'world-habitat-key');
  assert.deepEqual(JSON.parse(lastCall(calls).init.body), { habitatId: 9 });
});

test('APIs administrativas usam permissões e PUT idempotente', async () => {
  const { api, calls } = createApi();
  await api.getAdminPermissions('token-1');
  assert.equal(lastCall(calls).url, 'http://api.test/api/admin/permissions');
  await api.getWorldBuildingCatalog('token-1', 'normal');
  assert.equal(lastCall(calls).url, 'http://api.test/api/admin/worlds/normal/buildings');
  await api.getWorldDragonCatalog('token-1', 'normal');
  assert.equal(lastCall(calls).url, 'http://api.test/api/admin/worlds/normal/dragons');
  await api.saveWorldDragon('token-1', 'normal', 7, {
    catalogKey: 'stormwing', name: 'Stormwing', elements: ['Wind'], rarity: 'configured',
    classKey: 'configured-class', description: null, appearance: null, stats: { basePower: 55 }, enabled: true,
  }, 'dragon-catalog-key');
  assert.equal(lastCall(calls).url, 'http://api.test/api/admin/worlds/normal/dragons/7');
  assert.equal(lastCall(calls).init.method, 'PUT');
  assert.equal(lastCall(calls).init.headers['Idempotency-Key'], 'dragon-catalog-key');
  await api.createWorldDragon('token-1', 'normal', {
    catalogKey: 'new-stormwing', name: 'New Stormwing', elements: ['Wind'], rarity: 'configured',
    classKey: 'configured-class', description: 'Test species', appearance: {}, stats: { basePower: 20 }, enabled: true,
  }, 'dragon-create-key');
  assert.equal(lastCall(calls).url, 'http://api.test/api/admin/worlds/normal/dragons');
  assert.equal(lastCall(calls).init.method, 'POST');
  assert.equal(lastCall(calls).init.headers['Idempotency-Key'], 'dragon-create-key');
  await api.getAdminWorlds('token-1');
  assert.equal(lastCall(calls).url, 'http://api.test/api/admin/worlds');
  await api.createWorld('token-1', { worldKey: 'ancient', name: 'Ancient', availability: 'future', config: {} }, 'world-create-key');
  assert.equal(lastCall(calls).url, 'http://api.test/api/admin/worlds');
  assert.equal(lastCall(calls).init.method, 'POST');
  assert.equal(lastCall(calls).init.headers['Idempotency-Key'], 'world-create-key');
  await api.setWorldAvailability('token-1', 'ancient', 'active', 'world-open-key');
  assert.equal(lastCall(calls).url, 'http://api.test/api/admin/worlds/ancient/availability');
  await api.setPlayerWorldProgress('token-1', 'ancient', 13, { state: 'active', progress: {}, islandName: 'Island' }, 'player-world-key');
  assert.equal(lastCall(calls).url, 'http://api.test/api/admin/worlds/ancient/players/13/progress');
  assert.equal(lastCall(calls).init.headers['Idempotency-Key'], 'player-world-key');
  await api.saveWorldBuilding('token-1', 'normal', 'habitat.basic', {
    category: 'habitat', config: { construction: { cost: {} } }, enabled: true,
  }, 'catalog-save-key');
  assert.equal(lastCall(calls).init.method, 'PUT');
  assert.equal(lastCall(calls).init.headers['Idempotency-Key'], 'catalog-save-key');
  await api.saveWorldSettings('token-1', 'normal', { layout: { width: 4, height: 4 } }, 'settings-save-key');
  assert.equal(lastCall(calls).url, 'http://api.test/api/admin/worlds/normal/settings');
  assert.equal(lastCall(calls).init.method, 'PUT');
  assert.deepEqual(JSON.parse(lastCall(calls).init.body), { config: { layout: { width: 4, height: 4 } } });
});

test('consulta Mundo Normal e envia construcao/melhoria com chave idempotente', async () => {
  const { api, calls } = createApi();
  await api.getDragonEncyclopedia('token-1', 'normal');
  assert.equal(lastCall(calls).url, 'http://api.test/api/worlds/normal/dragon-catalog');
  await api.getWorlds('token-1');
  assert.equal(lastCall(calls).url, 'http://api.test/api/worlds');
  await api.getWorld('token-1');
  assert.equal(lastCall(calls).url, 'http://api.test/api/worlds/normal');
  assert.equal(lastCall(calls).init.method, 'GET');

  await api.constructBuilding('token-1', 'normal', 12, 'habitat.basic', { x: 2, y: 3 }, 'stable-build-key');
  assert.equal(lastCall(calls).url, 'http://api.test/api/worlds/normal/islands/12/buildings');
  assert.equal(lastCall(calls).init.method, 'POST');
  assert.equal(lastCall(calls).init.headers['Idempotency-Key'], 'stable-build-key');
  assert.deepEqual(JSON.parse(lastCall(calls).init.body), { buildingKey: 'habitat.basic', position: { x: 2, y: 3 } });
  await api.getMyDragons('token-1', 'ancient');
  assert.equal(lastCall(calls).url, 'http://api.test/api/players/my-dragons?worldKey=ancient');

  await api.upgradeBuilding('token-1', 'normal', 12, 44, 'stable-upgrade-key');
  assert.equal(lastCall(calls).url, 'http://api.test/api/worlds/normal/islands/12/buildings/44/upgrade');
  assert.equal(lastCall(calls).init.headers['Idempotency-Key'], 'stable-upgrade-key');
});

test('endpoints de reprodução e ovos usam caminhos e métodos corretos', async () => {
  const { api, calls } = createApi();

  await api.getBreedingSessions('token-1');
  assert.equal(lastCall(calls).url, 'http://api.test/api/breeding?worldKey=normal');
  assert.equal(lastCall(calls).init.method, 'GET');

  await api.getEggs('token-1');
  assert.equal(lastCall(calls).url, 'http://api.test/api/breeding/eggs?worldKey=normal');
  assert.equal(lastCall(calls).init.method, 'GET');

  await api.getRecipes('token-1');
  assert.equal(lastCall(calls).url, 'http://api.test/api/breeding/recipes?worldKey=normal');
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
