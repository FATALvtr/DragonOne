/**
 * island-grid.ts — grade lógica da ilha.
 *
 * Convenções (idênticas às de `server/src/services/worldBuildingService.js`):
 *  - `position.x` / `position.y` são o CANTO MÍNIMO da área ocupada, em células inteiras.
 *  - `rotation` 90 ou 270 troca largura e altura do footprint; 0 e 180 mantêm.
 *    A rotação NÃO muda o canto mínimo: a área sempre cresce para +x e +y.
 *  - A área ocupada é o retângulo semiaberto [x, x + w) × [y, y + h).
 *  - Dois objetos colidem quando seus retângulos se sobrepõem com área > 0
 *    (encostar nas bordas não é colisão).
 *  - Um `rotation` ausente no JSON do backend equivale a 0; use
 *    `normalizeGridPosition` ao ler dados da API.
 *
 * Tudo aqui é puro, independente de resolução, de zoom e de React Native.
 * O backend continua sendo a autoridade final: esta validação serve para
 * pré-visualização no cliente e para a cena, nunca para confirmar construção.
 */

export const ISLAND_ROTATIONS = [0, 90, 180, 270] as const;

export type GridRotation = (typeof ISLAND_ROTATIONS)[number];

/** Proteção de memória de `createIslandGrid` (não é uma regra de jogo). */
export const MAX_GRID_CELLS = 1_048_576;

export type IslandGridConfig = {
  /** Quantidade de células na horizontal (eixo x). */
  width: number;
  /** Quantidade de células na vertical (eixo y). */
  height: number;
};

export type GridCoordinate = {
  x: number;
  y: number;
};

export type GridPosition = GridCoordinate & {
  rotation: GridRotation;
};

export type GridFootprint = {
  width: number;
  height: number;
};

/** Objeto já posicionado na grade. */
export type GridOccupant = {
  id: string;
  kind: string;
  position: GridPosition;
  footprint: GridFootprint;
};

/** Identidade de um objeto que ainda será inserido na grade. */
export type GridObjectDescriptor = {
  id: string;
  kind: string;
};

export type GridCell = GridCoordinate & {
  /** `null` enquanto a célula estiver livre. */
  occupantId: string | null;
};

export type GridRect = {
  x0: number;
  y0: number;
  /** Exclusivo. */
  x1: number;
  /** Exclusivo. */
  y1: number;
};

export type GridValidationReason =
  | 'invalid_config'
  | 'invalid_position'
  | 'invalid_footprint'
  | 'invalid_rotation'
  | 'out_of_bounds'
  | 'collision'
  | 'invalid_occupant'
  | 'invalid_object'
  | 'duplicate_id';

export type GridValidationResult = {
  valid: boolean;
  reason: GridValidationReason | null;
  /** Ids dos ocupantes em colisão (somente quando `reason === 'collision'`). */
  conflictingIds: readonly string[];
  message: string;
};

export type PlaceObjectResult = {
  placed: boolean;
  /** Nova coleção quando `placed`; a coleção original, intacta, caso contrário. */
  occupants: readonly GridOccupant[];
  validation: GridValidationResult;
};

export type IslandLayoutResolution =
  | { status: 'configured'; layout: IslandGridConfig }
  | {
      /** `world.config.layout` ausente. O backend não valida posições nesse caso. */
      status: 'missing';
      /** `island.layout_json` tem dimensões válidas, mas o backend não as usa. */
      hasIslandLayoutJson: boolean;
    }
  | { status: 'invalid'; reason: string };

// ---------------------------------------------------------------------------
// Validação de formas básicas
// ---------------------------------------------------------------------------

export function isValidRotation(value: unknown): value is GridRotation {
  return value === 0 || value === 90 || value === 180 || value === 270;
}

export function isValidGridConfig(config: unknown): config is IslandGridConfig {
  if (typeof config !== 'object' || config === null) return false;
  const { width, height } = config as Record<string, unknown>;
  return (
    Number.isSafeInteger(width) && (width as number) >= 1 &&
    Number.isSafeInteger(height) && (height as number) >= 1
  );
}

export function isValidFootprint(footprint: unknown): footprint is GridFootprint {
  return isValidGridConfig(footprint);
}

/** Largura/altura efetivas depois da rotação, ou `null` se a entrada for inválida. */
export function getRotatedFootprint(
  footprint: GridFootprint,
  rotation: GridRotation,
): GridFootprint | null {
  if (!isValidFootprint(footprint) || !isValidRotation(rotation)) return null;
  return rotation === 90 || rotation === 270
    ? { width: footprint.height, height: footprint.width }
    : { width: footprint.width, height: footprint.height };
}

/** Retângulo ocupado (semiaberto), ou `null` se posição, footprint ou rotação forem inválidos. */
export function getFootprintRect(position: GridPosition, footprint: GridFootprint): GridRect | null {
  if (typeof position !== 'object' || position === null) return null;
  if (!Number.isSafeInteger(position.x) || !Number.isSafeInteger(position.y)) return null;
  const rotated = getRotatedFootprint(footprint, position.rotation);
  if (!rotated) return null;
  return {
    x0: position.x,
    y0: position.y,
    x1: position.x + rotated.width,
    y1: position.y + rotated.height,
  };
}

function rectsOverlap(a: GridRect, b: GridRect): boolean {
  return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
}

const VALID: GridValidationResult = Object.freeze({
  valid: true,
  reason: null,
  conflictingIds: Object.freeze([] as string[]),
  message: 'Posição válida.',
});

function fail(
  reason: GridValidationReason,
  message: string,
  conflictingIds: readonly string[] = [],
): GridValidationResult {
  return { valid: false, reason, conflictingIds, message };
}

// ---------------------------------------------------------------------------
// Dados vindos da API -> tipos da grade
// ---------------------------------------------------------------------------

/**
 * Converte o JSON de posição do backend (`{ x, y, rotation? }`) em `GridPosition`.
 * `rotation` ausente vira 0 (o backend aceita `undefined`). Devolve `null` se `x`/`y`
 * não forem inteiros seguros ou se a rotação for inválida. Não valida limites.
 */
export function normalizeGridPosition(raw: unknown): GridPosition | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const { x, y, rotation } = raw as Record<string, unknown>;
  if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y)) return null;
  const normalizedRotation = rotation === undefined ? 0 : rotation;
  if (!isValidRotation(normalizedRotation)) return null;
  return { x: x as number, y: y as number, rotation: normalizedRotation };
}

/** Converte `config.footprint` do catálogo em `GridFootprint`, ou `null` se inválido. */
export function normalizeFootprint(raw: unknown): GridFootprint | null {
  if (!isValidFootprint(raw)) return null;
  return { width: raw.width, height: raw.height };
}

/**
 * Resolve o layout da ilha a partir dos dados do mundo, sem presumir que exista.
 *
 * Fonte autoritativa: `world.config.layout` — é a única que o backend usa para validar
 * construções. `island.layout_json` NUNCA é usado como layout; só é reportado em
 * `hasIslandLayoutJson` para que a interface possa avisar a divergência.
 */
export function resolveIslandLayout(
  worldConfig: unknown,
  islandLayoutJson?: string | null,
): IslandLayoutResolution {
  const config =
    typeof worldConfig === 'object' && worldConfig !== null && !Array.isArray(worldConfig)
      ? (worldConfig as Record<string, unknown>)
      : null;
  const layout = config?.layout;

  if (layout === undefined || layout === null) {
    return { status: 'missing', hasIslandLayoutJson: hasUsableLayoutJson(islandLayoutJson) };
  }
  if (!isValidGridConfig(layout)) {
    return {
      status: 'invalid',
      reason: 'world.config.layout precisa ter width e height inteiros maiores que zero.',
    };
  }
  return { status: 'configured', layout: { width: layout.width, height: layout.height } };
}

function hasUsableLayoutJson(raw: string | null | undefined): boolean {
  if (typeof raw !== 'string' || raw.trim() === '') return false;
  try {
    return isValidGridConfig(JSON.parse(raw));
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// API da grade
// ---------------------------------------------------------------------------

/**
 * Cria a matriz de células, indexada `grid[y][x]`, todas sem ocupante.
 * @throws RangeError se as dimensões não forem inteiras positivas ou excederem `MAX_GRID_CELLS`.
 */
export function createIslandGrid(config: IslandGridConfig): GridCell[][] {
  if (!isValidGridConfig(config)) {
    throw new RangeError('A grade exige width e height inteiros e maiores que zero.');
  }
  if (config.width * config.height > MAX_GRID_CELLS) {
    throw new RangeError(`A grade excede o limite de ${MAX_GRID_CELLS} células.`);
  }
  const grid: GridCell[][] = [];
  for (let y = 0; y < config.height; y += 1) {
    const row: GridCell[] = [];
    for (let x = 0; x < config.width; x += 1) {
      row.push({ x, y, occupantId: null });
    }
    grid.push(row);
  }
  return grid;
}

/** `true` somente se TODA a área ocupada (já rotacionada) estiver dentro da grade. */
export function isInsideGrid(
  position: GridPosition,
  footprint: GridFootprint,
  config: IslandGridConfig,
): boolean {
  if (!isValidGridConfig(config)) return false;
  const rect = getFootprintRect(position, footprint);
  if (!rect) return false;
  return rect.x0 >= 0 && rect.y0 >= 0 && rect.x1 <= config.width && rect.y1 <= config.height;
}

/**
 * Coordenadas das células ocupadas, em ordem de linha (y externo, x interno).
 * Devolve lista vazia para entrada inválida ou área maior que `MAX_GRID_CELLS`
 * (use `canPlaceObject` para obter o motivo).
 */
export function getOccupiedCells(position: GridPosition, footprint: GridFootprint): GridCoordinate[] {
  const rect = getFootprintRect(position, footprint);
  if (!rect) return [];
  if ((rect.x1 - rect.x0) * (rect.y1 - rect.y0) > MAX_GRID_CELLS) return [];
  const cells: GridCoordinate[] = [];
  for (let y = rect.y0; y < rect.y1; y += 1) {
    for (let x = rect.x0; x < rect.x1; x += 1) {
      cells.push({ x, y });
    }
  }
  return cells;
}

/**
 * Valida, nesta ordem: configuração, coordenadas inteiras, footprint, rotação, limites e colisão.
 * Um ocupante existente com dados corrompidos bloqueia a validação (falha fechada), como o backend
 * (`BUILDING_LAYOUT_NEEDS_REPAIR`). `excludedId` ignora um ocupante (ex.: o próprio objeto ao movê-lo).
 */
export function canPlaceObject(
  position: GridPosition,
  footprint: GridFootprint,
  config: IslandGridConfig,
  occupants: readonly GridOccupant[],
  excludedId?: string,
): GridValidationResult {
  if (!isValidGridConfig(config)) {
    return fail('invalid_config', 'Dimensões da grade inválidas.');
  }
  if (
    typeof position !== 'object' || position === null ||
    !Number.isSafeInteger(position.x) || !Number.isSafeInteger(position.y)
  ) {
    return fail('invalid_position', 'As coordenadas precisam ser números inteiros.');
  }
  if (!isValidFootprint(footprint)) {
    return fail('invalid_footprint', 'O footprint precisa ter largura e altura inteiras maiores que zero.');
  }
  if (!isValidRotation(position.rotation)) {
    return fail('invalid_rotation', 'A rotação precisa ser 0, 90, 180 ou 270.');
  }

  const rect = getFootprintRect(position, footprint);
  if (!rect) {
    return fail('invalid_position', 'Posição ou footprint inválidos.');
  }
  if (rect.x0 < 0 || rect.y0 < 0 || rect.x1 > config.width || rect.y1 > config.height) {
    return fail('out_of_bounds', 'O objeto excede os limites da ilha.');
  }

  const conflictingIds: string[] = [];
  for (const occupant of occupants) {
    if (excludedId !== undefined && occupant.id === excludedId) continue;
    const other = getFootprintRect(occupant.position, occupant.footprint);
    if (!other) {
      return fail('invalid_occupant', `O ocupante "${String(occupant.id)}" tem posição ou área inválida.`);
    }
    if (rectsOverlap(rect, other)) conflictingIds.push(occupant.id);
  }
  if (conflictingIds.length > 0) {
    return fail('collision', 'A área já está ocupada por outro objeto.', conflictingIds);
  }
  return VALID;
}

/**
 * Valida e insere. Nunca permite sobreposição nem id duplicado. Não altera a coleção recebida:
 * devolve uma nova com cópias defensivas de posição e footprint.
 */
export function placeObject(
  position: GridPosition,
  footprint: GridFootprint,
  config: IslandGridConfig,
  occupants: readonly GridOccupant[],
  object: GridObjectDescriptor,
): PlaceObjectResult {
  const reject = (validation: GridValidationResult): PlaceObjectResult => ({
    placed: false,
    occupants,
    validation,
  });

  if (
    typeof object !== 'object' || object === null ||
    typeof object.id !== 'string' || object.id === '' ||
    typeof object.kind !== 'string'
  ) {
    return reject(fail('invalid_object', 'O objeto precisa ter id (texto não vazio) e kind.'));
  }
  if (occupants.some((occupant) => occupant.id === object.id)) {
    return reject(fail('duplicate_id', `Já existe um objeto com id "${object.id}".`));
  }

  const validation = canPlaceObject(position, footprint, config, occupants);
  if (!validation.valid) return reject(validation);

  return {
    placed: true,
    validation,
    occupants: [
      ...occupants,
      {
        id: object.id,
        kind: object.kind,
        position: { x: position.x, y: position.y, rotation: position.rotation },
        footprint: { width: footprint.width, height: footprint.height },
      },
    ],
  };
}

/**
 * Remove somente o ocupante com o id informado. Devolve sempre uma NOVA lista; os demais
 * ocupantes mantêm a mesma referência. Id inexistente não altera nada.
 */
export function removeObject(
  objectId: string,
  occupants: readonly GridOccupant[],
): GridOccupant[] {
  return occupants.filter((occupant) => occupant.id !== objectId);
}
