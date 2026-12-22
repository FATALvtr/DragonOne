export type Player = {
  id: number;
  username: string;
  email: string;
  level: number;
  experience: number;
  role?: string;
  created_at?: string;
};

export type PlayerResources = {
  ouro: number;
  comida: number;
  gemas: number;
};

export type OwnedDragon = {
  ownership_id: number;
  dragon_id: number;
  name: string;
  primary_element: string;
  elements: string | string[];
  rarity: string;
  description: string | null;
  base_power: number;
  level: number;
  experience: number;
  obtained_at: string;
  habitat_id?: number | null;
};

export type MyDragonsResponse = {
  total: number;
  dragons: OwnedDragon[];
};

export type TrainDragonResponse = {
  mensagem: string;
  dragon: {
    id: number;
    name: string;
    level: number;
    experience: number;
    power: number;
  };
};

export type FeedDragonResponse = TrainDragonResponse & {
  comidaRestante: number;
};

export type ResourcesResponse = {
  mensagem?: string;
  resources: PlayerResources;
};

export type Island = {
  id: number;
  name: string;
  level: number;
  created_at: string;
};

export type Habitat = {
  id: number;
  name: string;
  element: string;
  capacity: number;
  dragons_count: number;
};

export type IslandResponse = {
  mensagem?: string;
  island: Island;
  habitats: Habitat[];
};

export type AssignHabitatResponse =
  | {
      mensagem: string;
      dragon: string;
      habitat: null;
    }
  | {
      mensagem: string;
      dragon: string;
      habitat: string;
      ocupacao?: number;
      capacidade?: number;
    };

export type LoginResponse = {
  mensagem?: string;
  token: string;
  jogador: Player;
};

export type RegisterResponse = {
  mensagem: string;
  jogador: {
    id: number;
    username: string;
    email: string;
    level: number;
    experience?: number;
    created_at?: string;
  };
};

export type MeResponse = {
  mensagem?: string;
  jogador: Player;
};

export type BreedingParent = {
  ownership_id: number;
  dragon_id: number;
  nome: string;
  elemento: string;
  nivel: number;
};

export type BreedingEgg = {
  id: number;
  dragon_id: number;
  nome: string;
  raridade: string;
  status: string;
  iniciado_em: string;
  termina_em: string;
  chocou_em: string | null;
  pronto: boolean;
  restante_segundos: number;
};

export type BreedingSession = {
  id: number;
  status: 'breeding' | 'completed' | 'cancelled' | string;
  iniciada_em: string;
  termina_em: string;
  concluida_em: string | null;
  pronta: boolean;
  resultado_forcado: boolean | null;
  pais: BreedingParent[];
  ovo: BreedingEgg | null;
};

export type BreedingSessionsResponse = {
  total: number;
  reproducoes: BreedingSession[];
};

export type EggDragon = {
  id: number;
  nome: string;
  elemento: string;
  raridade: string;
};

export type EggListItem = {
  id: number;
  breeding_id: number | null;
  status: 'incubating' | 'hatched' | string;
  pronto: boolean;
  restante_segundos: number;
  iniciado_em: string;
  termina_em: string;
  chocou_em: string | null;
  dragon: EggDragon;
};

export type EggsResponse = {
  total: number;
  ovos: EggListItem[];
};

export type BreedingRecipeParent = {
  dragon_id: number;
  nome: string;
  elemento: string;
};

export type BreedingRecipeResult = {
  dragon_id: number;
  nome: string;
  raridade: string;
  peso: number;
};

export type BreedingRecipe = {
  id: number;
  reproducao_segundos: number;
  incubacao_segundos: number;
  pais: BreedingRecipeParent[];
  resultados: BreedingRecipeResult[];
};

export type BreedingRecipesResponse = {
  total: number;
  receitas: BreedingRecipe[];
};

export type StartBreedingResponse = {
  mensagem: string;
  reproducao: {
    id: number;
    status: string;
    duracao_segundos: number;
    termina_em: string;
  };
  pais: { nome: string; nivel: number }[];
};

export type CompleteBreedingResponse = {
  mensagem: string;
  ovo: {
    id: number;
    dragon_id: number;
    nome: string;
    raridade: string;
    status: string;
    incubacao_segundos: number;
    termina_em: string;
  };
};

export type CancelBreedingResponse = {
  mensagem: string;
  reproducao: {
    id: number;
    status: string;
  };
};

export type HatchEggResponse = {
  mensagem: string;
  ovo: {
    id: number;
    breeding_id: number | null;
    status: string;
    chocou_em: string;
  };
  dragon: OwnedDragon;
};
