import { requestJson, type FetchLike } from './http.ts';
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
};

export type DragonOneApi = {
  register(input: RegisterInput): Promise<RegisterResponse>;
  login(input: LoginInput): Promise<LoginResponse>;
  getMe(token: string): Promise<MeResponse>;
  getMyDragons(token: string): Promise<MyDragonsResponse>;
  trainDragon(token: string, dragonId: number): Promise<TrainDragonResponse>;
  feedDragon(token: string, dragonId: number): Promise<FeedDragonResponse>;
  getResources(token: string): Promise<ResourcesResponse>;
  getIsland(token: string): Promise<IslandResponse>;
  assignDragonHabitat(token: string, input: AssignHabitatInput): Promise<AssignHabitatResponse>;
  getBreedingSessions(token: string): Promise<BreedingSessionsResponse>;
  getEggs(token: string): Promise<EggsResponse>;
  getRecipes(token: string): Promise<BreedingRecipesResponse>;
  startBreeding(token: string, input: StartBreedingInput): Promise<StartBreedingResponse>;
  completeBreeding(token: string, breedingId: number): Promise<CompleteBreedingResponse>;
  cancelBreeding(token: string, breedingId: number): Promise<CancelBreedingResponse>;
  hatchEgg(token: string, eggId: number): Promise<HatchEggResponse>;
};

export function createDragonOneApi(options: DragonOneApiOptions): DragonOneApi {
  const baseUrl = options.baseUrl.replace(/\/+$/, '');
  const fetchImpl: FetchLike = options.fetchImpl ?? ((url, init) => fetch(url, init));

  const get = <T>(path: string, token: string) =>
    requestJson<T>(fetchImpl, `${baseUrl}${path}`, { method: 'GET', token });

  const post = <T>(path: string, body: unknown, token?: string) =>
    requestJson<T>(fetchImpl, `${baseUrl}${path}`, { method: 'POST', body, token });

  const patch = <T>(path: string, body: unknown, token: string) =>
    requestJson<T>(fetchImpl, `${baseUrl}${path}`, { method: 'PATCH', body, token });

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
    getMyDragons(token) {
      return get<MyDragonsResponse>('/players/my-dragons', token);
    },
    trainDragon(token, dragonId) {
      return post<TrainDragonResponse>(
        `/players/my-dragons/${segments(dragonId)}/train`,
        undefined,
        token,
      );
    },
    feedDragon(token, dragonId) {
      return post<FeedDragonResponse>(
        `/players/my-dragons/${segments(dragonId)}/feed`,
        undefined,
        token,
      );
    },
    getResources(token) {
      return get<ResourcesResponse>('/players/resources', token);
    },
    getIsland(token) {
      return get<IslandResponse>('/players/island', token);
    },
    assignDragonHabitat(token, input) {
      return patch<AssignHabitatResponse>(
        `/players/my-dragons/${segments(input.dragonId)}/habitat`,
        { habitatId: input.habitatId },
        token,
      );
    },
    getBreedingSessions(token) {
      return get<BreedingSessionsResponse>('/breeding', token);
    },
    getEggs(token) {
      return get<EggsResponse>('/breeding/eggs', token);
    },
    getRecipes(token) {
      return get<BreedingRecipesResponse>('/breeding/recipes', token);
    },
    startBreeding(token, input) {
      return post<StartBreedingResponse>('/breeding/start', input, token);
    },
    completeBreeding(token, breedingId) {
      return post<CompleteBreedingResponse>(
        `/breeding/${segments(breedingId)}/complete`,
        undefined,
        token,
      );
    },
    cancelBreeding(token, breedingId) {
      return post<CancelBreedingResponse>(
        `/breeding/${segments(breedingId)}/cancel`,
        undefined,
        token,
      );
    },
    hatchEgg(token, eggId) {
      return post<HatchEggResponse>(
        `/breeding/eggs/${segments(eggId)}/hatch`,
        undefined,
        token,
      );
    },
  };
}
