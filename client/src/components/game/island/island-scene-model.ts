/**
 * island-scene-model.ts — modelo puro da cena (sem React, sem react-native em runtime).
 *
 * Existe separado de `island-scene.tsx` para que tudo o que não é desenho possa ser testado com o
 * runner nativo do projeto (`node --test`), que não consegue carregar JSX nem react-native.
 *
 * Fonte de verdade: o backend. Nada aqui guarda ou inventa posições:
 *  - edifícios: `world.buildings[].position` + `config.footprint` (catálogo);
 *  - habitats: o backend NÃO dá posição ao habitat; ele ocupa a área do edifício
 *    `building_id`, então a cena o desenha na posição desse edifício;
 *  - dragões: o backend só informa o habitat (`world_habitat_id`). A posição de cada dragão é um
 *    "slot" de APRESENTAÇÃO derivado de forma determinística dentro da área do habitat; não é
 *    persistida e não é uma regra de jogo.
 */

import type { ImageSourcePropType } from 'react-native';

import type { OwnedDragon, WorldBuilding, WorldResponse } from '@/lib/types';
import {
  getOccupiedCells,
  getRotatedFootprint,
  isInsideGrid,
  isValidGridConfig,
  normalizeFootprint,
  normalizeGridPosition,
  resolveIslandLayout,
  type GridFootprint,
  type GridPosition,
  type IslandGridConfig,
  type IslandLayoutResolution,
} from './island-grid.ts';
import {
  gridToScreen,
  sortByDepth,
  type DepthSortable,
  type GridPoint,
  type IslandProjectionConfig,
  type ScreenPoint,
  type WorldRect,
} from './island-projection.ts';

// ---------------------------------------------------------------------------
// Tipos dos objetos de cena (não alteram os tipos da API)
// ---------------------------------------------------------------------------

export type SceneObjectKind = 'building' | 'habitat' | 'dragon';

type SceneObjectBase = {
  /** Único em toda a cena: `${kind}:${sourceId}`. Ids de tabelas diferentes não colidem. */
  id: string;
  /** Id numérico original do backend. Nunca é alterado. */
  sourceId: number;
  /** Chave entregue ao resolvedor de sprites (ex.: `building_key` ou `dragon_id`). */
  spriteKey: string;
  /** Camada de desenho. Padrão: habitat = chão (0); edifício e dragão = em pé (1). */
  layer?: number;
  /** Ajuste fino de profundidade para o ponto de ancoragem visual do sprite. */
  depthBias?: number;
};

export type SceneBuilding = SceneObjectBase & {
  kind: 'building';
  position: GridPosition;
  footprint: GridFootprint;
  level: number;
  state: WorldBuilding['state'];
};

export type SceneHabitat = SceneObjectBase & {
  kind: 'habitat';
  position: GridPosition;
  footprint: GridFootprint;
  buildingId: number;
  element: string;
  capacity: number;
  dragonsCount: number;
  level: number;
  state: WorldBuilding['state'];
};

export type SceneDragon = SceneObjectBase & {
  kind: 'dragon';
  /** Ponto contínuo da grade (slot de apresentação). */
  position: GridPoint;
  /** Padrão 1×1. */
  footprint?: GridFootprint;
  habitatId: number;
  element: string;
  level: number;
};

export type SceneObject = SceneBuilding | SceneHabitat | SceneDragon;

// ---------------------------------------------------------------------------
// Sprites (a cena não possui nenhum; recebe do registro real por injeção)
// ---------------------------------------------------------------------------

export type SceneSprite = {
  source: ImageSourcePropType;
  /** Tamanho do arquivo de imagem, em pixels. */
  width: number;
  height: number;
  /**
   * Pixel DA IMAGEM que fica sobre o ponto de apoio do objeto (centro da área ocupada na grade).
   * É dado de calibração do registro de sprites; a cena não presume valor nenhum.
   */
  anchorX: number;
  anchorY: number;
  /** Escala imagem → mundo. Padrão 1. */
  scale?: number;
};

/** Entrega o sprite de um objeto ou `null` se ainda não existe. Deve ser estável (useCallback). */
export type SpriteResolver = (object: SceneObject) => SceneSprite | null;

// ---------------------------------------------------------------------------
// Diagnósticos
// ---------------------------------------------------------------------------

export type SceneDiagnosticCode =
  | 'invalid_geometry'
  | 'missing_position'
  | 'out_of_bounds'
  | 'duplicate_id'
  | 'missing_sprite'
  | 'invalid_sprite'
  | 'habitat_without_building';

export type SceneDiagnostic = {
  objectId: string;
  code: SceneDiagnosticCode;
  message: string;
};

// ---------------------------------------------------------------------------
// Renderáveis
// ---------------------------------------------------------------------------

export const SCENE_LAYER_GROUND = 0;
export const SCENE_LAYER_STANDING = 1;

export function getDefaultLayer(kind: SceneObjectKind): number {
  return kind === 'habitat' ? SCENE_LAYER_GROUND : SCENE_LAYER_STANDING;
}

export type SceneRenderable = DepthSortable & {
  object: SceneObject;
  /** Ponto de MUNDO onde o objeto "pisa": centro da área ocupada. */
  groundPoint: ScreenPoint;
  sprite: SceneSprite | null;
  /** Retângulo do sprite em coordenadas de MUNDO (sem zoom). */
  spriteRect: WorldRect | null;
};

function isValidSprite(sprite: SceneSprite): boolean {
  const scale = sprite.scale ?? 1;
  return (
    Number.isFinite(sprite.width) && sprite.width > 0 &&
    Number.isFinite(sprite.height) && sprite.height > 0 &&
    Number.isFinite(sprite.anchorX) && Number.isFinite(sprite.anchorY) &&
    Number.isFinite(scale) && scale > 0
  );
}

export type BuildRenderablesInput = {
  layout: IslandGridConfig;
  projection: IslandProjectionConfig;
  objects: readonly SceneObject[];
  resolveSprite: SpriteResolver;
};

export type BuildRenderablesResult = {
  /** Do fundo para o primeiro plano. */
  renderables: SceneRenderable[];
  diagnostics: SceneDiagnostic[];
};

/**
 * Converte objetos lógicos em renderáveis ordenados por profundidade. Não altera nenhum objeto:
 * a posição lógica é lida e jamais reescrita. Objetos com geometria malformada ou id repetido não
 * são desenhados (e geram diagnóstico); objeto fora dos limites é desenhado e sinalizado.
 */
export function buildRenderables(input: BuildRenderablesInput): BuildRenderablesResult {
  const { layout, projection, objects, resolveSprite } = input;
  const diagnostics: SceneDiagnostic[] = [];
  const seen = new Set<string>();
  const items: SceneRenderable[] = [];

  for (const object of objects) {
    if (seen.has(object.id)) {
      diagnostics.push({
        objectId: object.id,
        code: 'duplicate_id',
        message: 'Id repetido na cena; a segunda ocorrência não foi desenhada.',
      });
      continue;
    }
    seen.add(object.id);

    const geometry = resolveGeometry(object, layout);
    if (!geometry) {
      diagnostics.push({
        objectId: object.id,
        code: 'invalid_geometry',
        message: 'Posição, área ou rotação inválidas; o objeto não foi desenhado.',
      });
      continue;
    }
    if (!geometry.insideLayout) {
      diagnostics.push({
        objectId: object.id,
        code: 'out_of_bounds',
        message: 'O objeto está fora dos limites do layout da ilha.',
      });
    }

    const groundPoint = gridToScreen(
      {
        x: geometry.position.x + geometry.rotated.width / 2,
        y: geometry.position.y + geometry.rotated.height / 2,
      },
      projection,
    );

    let sprite = resolveSprite(object);
    if (sprite === null) {
      diagnostics.push({
        objectId: object.id,
        code: 'missing_sprite',
        message: 'Sem sprite no registro; apenas a área lógica existe.',
      });
    } else if (!isValidSprite(sprite)) {
      diagnostics.push({
        objectId: object.id,
        code: 'invalid_sprite',
        message: 'Sprite com dimensões ou âncora inválidas; não foi desenhado.',
      });
      sprite = null;
    }

    const scale = sprite?.scale ?? 1;
    items.push({
      id: object.id,
      position: geometry.position,
      footprint: geometry.footprint,
      layer: object.layer ?? getDefaultLayer(object.kind),
      depthBias: object.depthBias ?? 0,
      object,
      groundPoint,
      sprite,
      spriteRect: sprite
        ? {
            x: groundPoint.x - sprite.anchorX * scale,
            y: groundPoint.y - sprite.anchorY * scale,
            width: sprite.width * scale,
            height: sprite.height * scale,
          }
        : null,
    });
  }

  return { renderables: sortByDepth(items), diagnostics };
}

type ResolvedGeometry = {
  position: GridPosition | (GridPoint & { rotation: 0 });
  footprint: GridFootprint;
  rotated: GridFootprint;
  insideLayout: boolean;
};

function resolveGeometry(object: SceneObject, layout: IslandGridConfig): ResolvedGeometry | null {
  if (!isValidGridConfig(layout)) return null;

  if (object.kind === 'dragon') {
    const x = object.position?.x;
    const y = object.position?.y;
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    const footprint = object.footprint ?? { width: 1, height: 1 };
    const rotated = getRotatedFootprint(footprint, 0);
    if (!rotated) return null;
    return {
      position: { x, y, rotation: 0 },
      footprint,
      rotated,
      insideLayout: x >= 0 && y >= 0 && x + rotated.width <= layout.width && y + rotated.height <= layout.height,
    };
  }

  const rotated = getRotatedFootprint(object.footprint, object.position?.rotation);
  if (!rotated || !Number.isSafeInteger(object.position.x) || !Number.isSafeInteger(object.position.y)) {
    return null;
  }
  return {
    position: object.position,
    footprint: object.footprint,
    rotated,
    insideLayout: isInsideGrid(object.position, object.footprint, layout),
  };
}

// ---------------------------------------------------------------------------
// Backend → modelo de cena
// ---------------------------------------------------------------------------

export type SceneModel = {
  layout: IslandLayoutResolution;
  buildings: SceneBuilding[];
  habitats: SceneHabitat[];
  dragons: SceneDragon[];
  diagnostics: SceneDiagnostic[];
};

/**
 * Monta a cena a partir do `WorldResponse` e dos dragões do jogador, sem criar uma segunda fonte
 * de posições. Sem `world.config.layout` válido o modelo vem vazio e `layout` explica o motivo
 * (`missing` ou `invalid`): o chamador decide como avisar o usuário.
 */
export function createSceneModelFromWorld(
  world: WorldResponse,
  ownedDragons: readonly OwnedDragon[],
): SceneModel {
  const layout = resolveIslandLayout(world.world.config, world.island?.layout_json);
  const model: SceneModel = { layout, buildings: [], habitats: [], dragons: [], diagnostics: [] };
  if (layout.status !== 'configured' || !world.island) return model;

  const habitatRowByBuildingId = new Map<number, WorldResponse['habitats'][number]>();
  for (const row of world.habitats) {
    if (row.building_id !== null && row.building_id !== undefined) {
      habitatRowByBuildingId.set(row.building_id, row);
    }
  }

  const placedBuildingIds = new Set<number>();
  for (const building of world.buildings) {
    const id = `building:${building.id}`;
    const position = normalizeGridPosition(building.position);
    if (!position) {
      model.diagnostics.push({
        objectId: id,
        code: 'missing_position',
        message: 'A construção não tem posição válida no backend; não foi desenhada.',
      });
      continue;
    }
    const footprint = normalizeFootprint(building.config?.footprint);
    if (!footprint) {
      model.diagnostics.push({
        objectId: id,
        code: 'invalid_geometry',
        message: 'O catálogo da construção não define um footprint válido; não foi desenhada.',
      });
      continue;
    }
    placedBuildingIds.add(building.id);

    const habitatRow = habitatRowByBuildingId.get(building.id);
    if (habitatRow) {
      model.habitats.push({
        kind: 'habitat',
        id: `habitat:${habitatRow.id}`,
        sourceId: habitatRow.id,
        spriteKey: building.building_key ?? habitatRow.building_key ?? '',
        position,
        footprint,
        buildingId: building.id,
        element: habitatRow.element,
        capacity: habitatRow.capacity,
        dragonsCount: habitatRow.dragons_count,
        level: building.level,
        state: building.state,
      });
    } else {
      model.buildings.push({
        kind: 'building',
        id,
        sourceId: building.id,
        spriteKey: building.building_key ?? '',
        position,
        footprint,
        level: building.level,
        state: building.state,
      });
    }
  }

  for (const row of world.habitats) {
    if (row.building_id === null || row.building_id === undefined || !placedBuildingIds.has(row.building_id)) {
      model.diagnostics.push({
        objectId: `habitat:${row.id}`,
        code: 'habitat_without_building',
        message: 'O habitat não está ligado a uma construção posicionada; não foi desenhado.',
      });
    }
  }

  model.dragons.push(...deriveDragonSlots(model.habitats, ownedDragons));
  return model;
}

/**
 * Distribui os dragões de cada habitat pelas células da área do habitat, em ordem de
 * `ownership_id` (determinístico). Mais dragões que células reaproveitam as células em rodízio.
 * Dragão sem habitat não aparece na ilha.
 */
export function deriveDragonSlots(
  habitats: readonly SceneHabitat[],
  ownedDragons: readonly OwnedDragon[],
): SceneDragon[] {
  const byHabitat = new Map<number, OwnedDragon[]>();
  for (const dragon of ownedDragons) {
    const habitatId = dragon.world_habitat_id;
    if (habitatId === null || habitatId === undefined) continue;
    const list = byHabitat.get(habitatId);
    if (list) list.push(dragon);
    else byHabitat.set(habitatId, [dragon]);
  }

  const result: SceneDragon[] = [];
  for (const habitat of habitats) {
    const assigned = byHabitat.get(habitat.sourceId);
    if (!assigned) continue;
    const cells = getOccupiedCells(habitat.position, habitat.footprint);
    if (cells.length === 0) continue;
    [...assigned]
      .sort((a, b) => a.ownership_id - b.ownership_id)
      .forEach((dragon, index) => {
        const cell = cells[index % cells.length];
        result.push({
          kind: 'dragon',
          id: `dragon:${dragon.ownership_id}`,
          sourceId: dragon.ownership_id,
          spriteKey: String(dragon.dragon_id),
          position: { x: cell.x, y: cell.y },
          habitatId: habitat.sourceId,
          element: dragon.primary_element,
          level: dragon.level,
        });
      });
  }
  return result;
}
