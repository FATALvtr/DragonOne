import { ApiError, requestJson, type FetchLike } from './http.ts';
import {
  enqueueOfflineOperation,
  playerIdFromToken,
  syncOfflineOperations,
} from './offline-queue.ts';
import { OfflineQueuedError } from './offline-queued-error.ts';
import type {
  AssignHabitatResponse,
  BreedingRecipesResponse,
  BreedingSessionsResponse,
  CancelBreedingResponse,
  CompleteBreedingResponse,
  EggsResponse,
  FeedDragonResponse,
  HatchEggResponse,
  IslandResponse,
  LoginResponse,
  MeResponse,
  MyDragonsResponse,
  RegisterResponse,
  ResourcesResponse,
  StartBreedingResponse,
  TrainDragonResponse,
  WorldBuildingMutationResponse,
  WorldResponse,
  AdminPermissionsResponse,
  WorldBuildingCatalogResponse,
  AdminWorldsResponse,
  AdminBreedingRecipesResponse,
  CollectBuildingProductionResponse,
  AdminEvolutionRulesResponse,
  EvolutionOptionsResponse,
  PlayerWorldsResponse,
  WorldDragonCatalogResponse,
  SaveWorldDragonInput,
  DragonEncyclopediaResponse,
} from './types.ts';

export type DragonOneApiOptions = {
  baseUrl: string;
  fetchImpl?: FetchLike;
};

export type RegisterInput = {
  username: string;
  email: string;
  senha: string;
};

export type LoginInput = {
  email: string;
  senha: string;
};

export type AssignHabitatInput = {
  dragonId: number;
  habitatId: number | null;
};

export type StartBreedingInput = {
  parent1Id: number;
  parent2Id: number;
  worldKey?: string;
};

export type DragonOneApi = {
  register(input: RegisterInput): Promise<RegisterResponse>;
  login(input: LoginInput): Promise<LoginResponse>;
  getMe(token: string): Promise<MeResponse>;
  getMyDragons(token: string, worldKey?: string): Promise<MyDragonsResponse>;
  trainDragon(token: string, dragonId: number, idempotencyKey?: string): Promise<TrainDragonResponse>;
  feedDragon(token: string, dragonId: number, idempotencyKey?: string): Promise<FeedDragonResponse>;
  getResources(token: string, worldKey?: string): Promise<ResourcesResponse>;
  getIsland(token: string): Promise<IslandResponse>;
  getWorld(token: string, worldKey?: string): Promise<WorldResponse>;
  getDragonEncyclopedia(token: string, worldKey?: string): Promise<DragonEncyclopediaResponse>;
  getWorlds(token: string): Promise<PlayerWorldsResponse>;
  constructBuilding(token: string, worldKey: string, islandId: number, buildingKey: string, position?: Record<string, unknown>, idempotencyKey?: string): Promise<WorldBuildingMutationResponse>;
  upgradeBuilding(token: string, worldKey: string, islandId: number, buildingId: number, idempotencyKey?: string): Promise<WorldBuildingMutationResponse>;
  collectBuildingProduction(token: string, worldKey: string, islandId: number, buildingId: number, idempotencyKey: string): Promise<CollectBuildingProductionResponse>;
  getAdminPermissions(token: string): Promise<AdminPermissionsResponse>;
  getAdminWorlds(token: string): Promise<AdminWorldsResponse>;
  getAdminBreedingRecipes(token: string, worldKey: string): Promise<AdminBreedingRecipesResponse>;
  saveAdminBreedingRecipe(token: string, worldKey: string, recipeKey: string,
    input: { parent1DragonId: number; parent2DragonId: number; breedingSeconds: number; incubationSeconds: number; enabled: boolean;
      results: { dragonId: number; weight: number; enabled: boolean }[] }, idempotencyKey: string): Promise<{ recipe: Record<string, unknown> }>;
  getAdminEvolutionRules(token: string, worldKey: string): Promise<AdminEvolutionRulesResponse>;
  saveAdminEvolutionRule(token: string, worldKey: string, ruleKey: string, input: Record<string, unknown>, idempotencyKey: string): Promise<{ rule: Record<string, unknown> }>;
  getEvolutionOptions(token: string, worldKey?: string): Promise<EvolutionOptionsResponse>;
  evolveDragon(token: string, ownershipId: number, worldKey: string, ruleKey: string, idempotencyKey: string): Promise<{ mensagem: string; evolution: Record<string, unknown> }>;
  createWorld(token: string, input: { worldKey: string; name: string; availability: string; config: Record<string, unknown> }, idempotencyKey: string): Promise<{ world: { id: number; world_key: string; name: string; availability: string } }>;
  setWorldAvailability(token: string, worldKey: string, availability: string, idempotencyKey: string): Promise<{ worldKey: string; availability: string }>;
  setPlayerWorldProgress(token: string, worldKey: string, playerId: number, input: { state: string; progress: Record<string, unknown>; islandName?: string }, idempotencyKey: string): Promise<{ playerId: number; worldKey: string; state: string; progress: Record<string, unknown> }>;
  getWorldBuildingCatalog(token: string, worldKey: string): Promise<WorldBuildingCatalogResponse>;
  getWorldDragonCatalog(token: string, worldKey: string): Promise<WorldDragonCatalogResponse>;
  saveWorldDragon(token: string, worldKey: string, dragonId: number, input: SaveWorldDragonInput, idempotencyKey: string): Promise<{ dragon: Record<string, unknown> }>;
  createWorldDragon(token: string, worldKey: string, input: SaveWorldDragonInput, idempotencyKey: string): Promise<{ dragon: Record<string, unknown> }>;
  saveWorldBuilding(token: string, worldKey: string, buildingKey: string, input: { category: string; config: Record<string, unknown>; enabled: boolean }, idempotencyKey: string): Promise<{ building: { id: number; building_key: string; category: string; config: Record<string, unknown>; enabled: number } }>;
  saveWorldSettings(token: string, worldKey: string, config: Record<string, unknown>, idempotencyKey: string): Promise<{ worldKey: string; config: Record<string, unknown> }>;
  assignDragonHabitat(token: string, input: AssignHabitatInput, idempotencyKey?: string): Promise<AssignHabitatResponse>;
  assignWorldHabitat(token: string, worldKey: string, input: AssignHabitatInput, idempotencyKey?: string): Promise<{ habitat: { id: number; dragons_count: number; capacity: number } | null }>;
  getBreedingSessions(token: string, worldKey?: string): Promise<BreedingSessionsResponse>;
  getEggs(token: string, worldKey?: string): Promise<EggsResponse>;
  getRecipes(token: string, worldKey?: string): Promise<BreedingRecipesResponse>;
  startBreeding(token: string, input: StartBreedingInput, idempotencyKey?: string): Promise<StartBreedingResponse>;
  completeBreeding(token: string, breedingId: number, idempotencyKey?: string): Promise<CompleteBreedingResponse>;
  cancelBreeding(token: string, breedingId: number, idempotencyKey?: string): Promise<CancelBreedingResponse>;
  hatchEgg(token: string, eggId: number, idempotencyKey?: string): Promise<HatchEggResponse>;
};

export function createOperationKey(): string {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `d01-${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

export function createDragonOneApi(options: DragonOneApiOptions): DragonOneApi {
  const baseUrl = options.baseUrl.replace(/\/+$/, '');
  const fetchImpl: FetchLike = options.fetchImpl ?? ((url, init) => fetch(url, init));

  const get = <T>(path: string, token: string) =>
    requestJson<T>(fetchImpl, `${baseUrl}${path}`, { method: 'GET', token }).then(result => {
      const playerId = playerIdFromToken(token);
      if (playerId) void syncOfflineOperations(playerId, token, baseUrl, fetchImpl);
      return result;
    });

  const mutate = async <T>(path: string, method: 'POST' | 'PATCH', body: unknown, token: string, key?: string) => {
    const operationKey = key ?? createOperationKey();
    try {
      return await requestJson<T>(fetchImpl, `${baseUrl}${path}`, {
        method, body, token, idempotencyKey: operationKey,
      });
    } catch (error) {
      const playerId = playerIdFromToken(token);
      if (error instanceof ApiError && error.status === 0 && playerId) {
        await enqueueOfflineOperation({
          playerId,
          key: operationKey,
          method,
          path,
          body,
          createdAt: new Date().toISOString(),
          state: 'pending',
        });
        throw new OfflineQueuedError(operationKey);
      }
      throw error;
    }
  };

  const post = <T>(path: string, body: unknown, token?: string, idempotencyKey?: string) =>
    token
      ? mutate<T>(path, 'POST', body, token, idempotencyKey)
      : requestJson<T>(fetchImpl, `${baseUrl}${path}`, { method: 'POST', body });

  const patch = <T>(path: string, body: unknown, token: string, idempotencyKey?: string) =>
    mutate<T>(path, 'PATCH', body, token, idempotencyKey);

  const segments = (value: number) => encodeURIComponent(String(value));

  return {
    register(input) {
      return post<RegisterResponse>('/auth/register', input);
    },
    login(input) {
      return post<LoginResponse>('/auth/login', input);
    },
    getMe(token) {
      return get<MeResponse>('/players/me', token);
    },
    getMyDragons(token, worldKey = 'normal') {
      return get<MyDragonsResponse>(`/players/my-dragons?worldKey=${encodeURIComponent(worldKey)}`, token);
    },
    trainDragon(token, dragonId, idempotencyKey) {
      return post<TrainDragonResponse>(
        `/players/my-dragons/${segments(dragonId)}/train`,
        undefined,
        token,
        idempotencyKey,
      );
    },
    feedDragon(token, dragonId, idempotencyKey) {
      return post<FeedDragonResponse>(
        `/players/my-dragons/${segments(dragonId)}/feed`,
        undefined,
        token,
        idempotencyKey,
      );
    },
    getResources(token, worldKey = 'normal') {
      return get<ResourcesResponse>(`/players/resources?worldKey=${encodeURIComponent(worldKey)}`, token);
    },
    getIsland(token) {
      return get<IslandResponse>('/players/island', token);
    },
    getWorld(token, worldKey = 'normal') {
      return get<WorldResponse>(`/worlds/${encodeURIComponent(worldKey)}`, token);
    },
    getDragonEncyclopedia(token, worldKey = 'normal') {
      return get<DragonEncyclopediaResponse>(`/worlds/${encodeURIComponent(worldKey)}/dragon-catalog`, token);
    },
    getWorlds(token) {
      return get<PlayerWorldsResponse>('/worlds', token);
    },
    constructBuilding(token, worldKey, islandId, buildingKey, position = {}, idempotencyKey) {
      return post<WorldBuildingMutationResponse>(
        `/worlds/${encodeURIComponent(worldKey)}/islands/${segments(islandId)}/buildings`,
        { buildingKey, position }, token, idempotencyKey,
      );
    },
    upgradeBuilding(token, worldKey, islandId, buildingId, idempotencyKey) {
      return post<WorldBuildingMutationResponse>(
        `/worlds/${encodeURIComponent(worldKey)}/islands/${segments(islandId)}/buildings/${segments(buildingId)}/upgrade`,
        {}, token, idempotencyKey,
      );
    },
    collectBuildingProduction(token, worldKey, islandId, buildingId, idempotencyKey) {
      return post<CollectBuildingProductionResponse>(
        `/worlds/${encodeURIComponent(worldKey)}/islands/${segments(islandId)}/buildings/${segments(buildingId)}/collect`,
        {}, token, idempotencyKey,
      );
    },
    getAdminPermissions(token) {
      return get<AdminPermissionsResponse>('/admin/permissions', token);
    },
    getAdminWorlds(token) {
      return get<AdminWorldsResponse>('/admin/worlds', token);
    },
    getAdminBreedingRecipes(token, worldKey) {
      return get<AdminBreedingRecipesResponse>(`/admin/worlds/${encodeURIComponent(worldKey)}/breeding-recipes`, token);
    },
    saveAdminBreedingRecipe(token, worldKey, recipeKey, input, idempotencyKey) {
      return requestJson(fetchImpl, `${baseUrl}/admin/worlds/${encodeURIComponent(worldKey)}/breeding-recipes/${encodeURIComponent(recipeKey)}`, {
        method: 'PUT', body: input, token, idempotencyKey,
      });
    },
    getAdminEvolutionRules(token, worldKey) {
      return get<AdminEvolutionRulesResponse>(`/admin/worlds/${encodeURIComponent(worldKey)}/evolution-rules`, token);
    },
    saveAdminEvolutionRule(token, worldKey, ruleKey, input, idempotencyKey) {
      return requestJson(fetchImpl, `${baseUrl}/admin/worlds/${encodeURIComponent(worldKey)}/evolution-rules/${encodeURIComponent(ruleKey)}`, {
        method: 'PUT', body: input, token, idempotencyKey,
      });
    },
    getEvolutionOptions(token, worldKey = 'normal') {
      return get<EvolutionOptionsResponse>(`/players/evolutions?worldKey=${encodeURIComponent(worldKey)}`, token);
    },
    evolveDragon(token, ownershipId, worldKey, ruleKey, idempotencyKey) {
      return post(`/players/my-dragons/${segments(ownershipId)}/evolve`, { worldKey, ruleKey }, token, idempotencyKey);
    },
    createWorld(token, input, idempotencyKey) {
      return requestJson(fetchImpl, `${baseUrl}/admin/worlds`, {
        method: 'POST', body: input, token, idempotencyKey,
      });
    },
    setWorldAvailability(token, worldKey, availability, idempotencyKey) {
      return requestJson(fetchImpl, `${baseUrl}/admin/worlds/${encodeURIComponent(worldKey)}/availability`, {
        method: 'PUT', body: { availability }, token, idempotencyKey,
      });
    },
    setPlayerWorldProgress(token, worldKey, playerId, input, idempotencyKey) {
      return requestJson(fetchImpl, `${baseUrl}/admin/worlds/${encodeURIComponent(worldKey)}/players/${segments(playerId)}/progress`, {
        method: 'PUT', body: input, token, idempotencyKey,
      });
    },
    getWorldBuildingCatalog(token, worldKey) {
      return get<WorldBuildingCatalogResponse>(`/admin/worlds/${encodeURIComponent(worldKey)}/buildings`, token);
    },
    getWorldDragonCatalog(token, worldKey) {
      return get<WorldDragonCatalogResponse>(`/admin/worlds/${encodeURIComponent(worldKey)}/dragons`, token);
    },
    saveWorldDragon(token, worldKey, dragonId, input, idempotencyKey) {
      return requestJson(fetchImpl, `${baseUrl}/admin/worlds/${encodeURIComponent(worldKey)}/dragons/${segments(dragonId)}`, {
        method: 'PUT', body: input, token, idempotencyKey,
      });
    },
    createWorldDragon(token, worldKey, input, idempotencyKey) {
      return requestJson(fetchImpl, `${baseUrl}/admin/worlds/${encodeURIComponent(worldKey)}/dragons`, {
        method: 'POST', body: input, token, idempotencyKey,
      });
    },
    saveWorldBuilding(token, worldKey, buildingKey, input, idempotencyKey) {
      return requestJson(fetchImpl, `${baseUrl}/admin/worlds/${encodeURIComponent(worldKey)}/buildings/${encodeURIComponent(buildingKey)}`, {
        method: 'PUT', body: input, token, idempotencyKey,
      });
    },
    saveWorldSettings(token, worldKey, config, idempotencyKey) {
      return requestJson(fetchImpl, `${baseUrl}/admin/worlds/${encodeURIComponent(worldKey)}/settings`, {
        method: 'PUT', body: { config }, token, idempotencyKey,
      });
    },
    assignDragonHabitat(token, input, idempotencyKey) {
      return patch<AssignHabitatResponse>(
        `/players/my-dragons/${segments(input.dragonId)}/habitat`,
        { habitatId: input.habitatId },
        token,
        idempotencyKey,
      );
    },
    assignWorldHabitat(token, worldKey, input, idempotencyKey) {
      return patch(`/worlds/${encodeURIComponent(worldKey)}/dragons/${segments(input.dragonId)}/habitat`,
        { habitatId: input.habitatId }, token, idempotencyKey);
    },
    getBreedingSessions(token, worldKey = 'normal') {
      return get<BreedingSessionsResponse>(`/breeding?worldKey=${encodeURIComponent(worldKey)}`, token);
    },
    getEggs(token, worldKey = 'normal') {
      return get<EggsResponse>(`/breeding/eggs?worldKey=${encodeURIComponent(worldKey)}`, token);
    },
    getRecipes(token, worldKey = 'normal') {
      return get<BreedingRecipesResponse>(`/breeding/recipes?worldKey=${encodeURIComponent(worldKey)}`, token);
    },
    startBreeding(token, input, idempotencyKey) {
      return post<StartBreedingResponse>('/breeding/start', input, token, idempotencyKey);
    },
    completeBreeding(token, breedingId, idempotencyKey) {
      return post<CompleteBreedingResponse>(
        `/breeding/${segments(breedingId)}/complete`,
        undefined,
        token,
        idempotencyKey,
      );
    },
    cancelBreeding(token, breedingId, idempotencyKey) {
      return post<CancelBreedingResponse>(
        `/breeding/${segments(breedingId)}/cancel`,
        undefined,
        token,
        idempotencyKey,
      );
    },
    hatchEgg(token, eggId, idempotencyKey) {
      return post<HatchEggResponse>(
        `/breeding/eggs/${segments(eggId)}/hatch`,
        undefined,
        token,
        idempotencyKey,
      );
    },
  };
}
