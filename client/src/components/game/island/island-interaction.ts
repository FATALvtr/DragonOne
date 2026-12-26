/**
 * island-interaction.ts — lógica PURA de interação da ilha (sem React, sem react-native).
 *
 * O que vive aqui:
 *  - máquina de gestos (toque, arrasto e pinça) que transforma "fotografias" dos dedos em novas
 *    câmeras e em toques válidos, com as regras que evitam "cliques fantasmas";
 *  - resolução de um toque em objeto/célula usando a projeção (pixel → mundo → grade);
 *  - estado de seleção (selecionar, trocar, limpar, reconciliar quando o objeto some);
 *  - geometria do marcador de seleção (losango) para qualquer câmera.
 *
 * Quem liga isto ao React Native é `use-island-interaction.ts`; quem desenha é `island-scene.tsx`.
 *
 * Contrato dos gestos: toda função recebe a lista COMPLETA de dedos naquele instante
 * (`event.nativeEvent.touches`), nunca deltas. Por isso o resultado é idempotente: receber duas vezes
 * o mesmo instantâneo (ex.: `onResponderGrant` + `onResponderStart` no primeiro toque) não muda nada.
 *
 * Cliques fantasmas evitados (cada regra tem teste):
 *  1. toque que virou arrasto, mesmo que o dedo volte ao ponto de partida;
 *  2. qualquer gesto que teve dois ou mais dedos (pinça), inclusive ao levantar um dedo de cada vez;
 *  3. toque longo demais;
 *  4. gesto cancelado pelo sistema (terminate) — nunca vira toque;
 *  5. o mesmo toque entregue duas vezes em seguida, no mesmo ponto;
 *  6. coordenadas não finitas, ou toque fora do viewport;
 *  7. toque no mar (fora do layout da ilha): não gera célula nem seleção de objeto.
 */

import {
  getRotatedFootprint,
  type GridCoordinate,
  type GridFootprint,
  type IslandGridConfig,
} from './island-grid.ts';
import {
  clampCameraToBounds,
  decomposeAffine,
  getFootprintAffine,
  gridToScreen,
  isValidCamera,
  pickObjectAt,
  screenToCell,
  viewportToWorld,
  worldToViewport,
  zoomAt,
  type GridPlacement,
  type IslandCamera,
  type IslandProjectionConfig,
  type ScreenPoint,
  type ViewportSize,
  type WorldRect,
} from './island-projection.ts';
import type { SceneObject, SceneObjectKind, SceneRenderable } from './island-scene-model.ts';

// ---------------------------------------------------------------------------
// Configuração
// ---------------------------------------------------------------------------

export type InteractionConfig = {
  /** Deslocamento máximo (px) para um toque continuar sendo toque; acima disso vira arrasto. */
  slopPx: number;
  /** Duração máxima (ms) de um toque; acima disso é um toque longo, que não seleciona. */
  tapMaxDurationMs: number;
  /** Dois toques no mesmo ponto em menos que isto (ms) contam como um só. */
  duplicateTapWindowMs: number;
  /** Distância mínima (px) entre os dedos para a pinça ter uma base de escala estável. */
  minPinchDistancePx: number;
};

/** Valores de conveniência. NÃO foram calibrados contra o jogo original. */
export const DEFAULT_INTERACTION_CONFIG: InteractionConfig = Object.freeze({
  slopPx: 10,
  tapMaxDurationMs: 500,
  duplicateTapWindowMs: 120,
  minPinchDistancePx: 24,
});

/** Tipos selecionáveis por padrão. */
export const DEFAULT_SELECTABLE_KINDS: readonly SceneObjectKind[] = Object.freeze([
  'dragon',
  'habitat',
  'building',
] as const);

// ---------------------------------------------------------------------------
// Toques
// ---------------------------------------------------------------------------

/** Dedo no espaço do viewport (pixels do componente). */
export type TouchPoint = {
  id: number;
  x: number;
  y: number;
};

/** Formato mínimo de `nativeEvent.touches` (React Native e React Native Web). */
export type RawTouch = {
  identifier?: number;
  locationX: number;
  locationY: number;
};

export function toTouchPoints(touches: readonly RawTouch[] | null | undefined): TouchPoint[] {
  if (!touches) return [];
  return normalizeTouches(
    touches.map((touch, index) => ({
      id: typeof touch.identifier === 'number' ? touch.identifier : index,
      x: touch.locationX,
      y: touch.locationY,
    })),
  );
}

/** Descarta dedos com coordenadas inválidas, remove ids repetidos e ordena por id. */
export function normalizeTouches(touches: readonly TouchPoint[]): TouchPoint[] {
  const byId = new Map<number, TouchPoint>();
  for (const touch of touches) {
    if (!touch || !Number.isFinite(touch.x) || !Number.isFinite(touch.y) || !Number.isFinite(touch.id)) continue;
    byId.set(touch.id, touch);
  }
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

// ---------------------------------------------------------------------------
// Máquina de gestos
// ---------------------------------------------------------------------------

export type TapRecord = { x: number; y: number; time: number };

/** Toque válido, em coordenadas do viewport. */
export type TapEvent = TapRecord;

type GestureCommon = { lastTap: TapRecord | null };

export type GestureState = GestureCommon &
  (
    | { phase: 'idle' }
    | { phase: 'pending'; origin: TouchPoint; startTime: number; maxDistance: number }
    | { phase: 'panning'; anchor: TouchPoint }
    | {
        phase: 'pinching';
        baseCamera: IslandCamera;
        baseDistance: number;
        baseMidpoint: ScreenPoint;
        ids: readonly [number, number];
      }
  );

export type GestureContext = {
  /** Câmera atual (a que está na tela). */
  camera: IslandCamera;
  viewport: ViewportSize;
  /** Limites da ilha no espaço de mundo; `null` desliga o limite. */
  bounds: WorldRect | null;
  boundsPadding: number;
  config: InteractionConfig;
};

export type GestureUpdate = {
  state: GestureState;
  /** Mesma referência de `ctx.camera` quando nada mudou. */
  camera: IslandCamera;
  /** Preenchido somente quando o gesto terminou como um toque válido. */
  tap: TapEvent | null;
};

export function createGestureState(): GestureState {
  return { phase: 'idle', lastTap: null };
}

/** Gesto interrompido pelo sistema: nunca vira toque. Preserva o registro anti-duplicidade. */
export function cancelGesture(state: GestureState): GestureState {
  return { phase: 'idle', lastTap: state.lastTap };
}

function sameCamera(a: IslandCamera, b: IslandCamera): boolean {
  return a.zoom === b.zoom && a.centerX === b.centerX && a.centerY === b.centerY &&
    a.minZoom === b.minZoom && a.maxZoom === b.maxZoom;
}

function applyBounds(camera: IslandCamera, ctx: GestureContext): IslandCamera {
  return ctx.bounds ? clampCameraToBounds(camera, ctx.viewport, ctx.bounds, ctx.boundsPadding) : camera;
}

/** Arrasta a câmera: o mundo acompanha o dedo, então o centro anda no sentido oposto. */
export function panCameraBy(
  camera: IslandCamera,
  deltaX: number,
  deltaY: number,
  ctx: Pick<GestureContext, 'viewport' | 'bounds' | 'boundsPadding'>,
): IslandCamera {
  if (!Number.isFinite(deltaX) || !Number.isFinite(deltaY) || (deltaX === 0 && deltaY === 0)) return camera;
  const moved: IslandCamera = {
    ...camera,
    centerX: camera.centerX - deltaX / camera.zoom,
    centerY: camera.centerY - deltaY / camera.zoom,
  };
  const bounded = ctx.bounds ? clampCameraToBounds(moved, ctx.viewport, ctx.bounds, ctx.boundsPadding) : moved;
  return sameCamera(bounded, camera) ? camera : bounded;
}

function distance(a: ScreenPoint, b: ScreenPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function midpoint(a: ScreenPoint, b: ScreenPoint): ScreenPoint {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function startPinch(
  points: readonly TouchPoint[],
  camera: IslandCamera,
  config: InteractionConfig,
  lastTap: TapRecord | null,
): GestureState {
  const [first, second] = points;
  return {
    phase: 'pinching',
    baseCamera: camera,
    baseDistance: Math.max(distance(first, second), config.minPinchDistancePx),
    baseMidpoint: midpoint(first, second),
    ids: [first.id, second.id],
    lastTap,
  };
}

function releasePending(
  state: Extract<GestureState, { phase: 'pending' }>,
  time: number,
  ctx: GestureContext,
): GestureUpdate {
  const { config } = ctx;
  const idle: GestureState = { phase: 'idle', lastTap: state.lastTap };
  const duration = time - state.startTime;
  const eligible =
    duration >= 0 && duration <= config.tapMaxDurationMs && state.maxDistance <= config.slopPx;
  if (!eligible) return { state: idle, camera: ctx.camera, tap: null };

  const tap: TapEvent = { x: state.origin.x, y: state.origin.y, time };
  const last = state.lastTap;
  const duplicate =
    last !== null &&
    time >= last.time &&
    time - last.time < config.duplicateTapWindowMs &&
    distance(last, tap) <= config.slopPx;
  if (duplicate) return { state: idle, camera: ctx.camera, tap: null };

  return { state: { phase: 'idle', lastTap: tap }, camera: ctx.camera, tap };
}

/**
 * Avança a máquina de gestos com o instantâneo atual dos dedos.
 *
 * Fases: `idle` → `pending` (1 dedo, ainda pode ser toque) → `panning` (arrasto) | `pinching`
 * (2+ dedos). `panning` e `pinching` nunca voltam a `pending`, então nunca terminam em toque.
 * Ao cruzar `slopPx`, o arrasto começa a partir da posição ATUAL do dedo (a folga inicial é
 * descartada), sem salto da câmera.
 */
export function updateGesture(
  state: GestureState,
  touches: readonly TouchPoint[],
  time: number,
  ctx: GestureContext,
): GestureUpdate {
  const unchanged: GestureUpdate = { state, camera: ctx.camera, tap: null };
  if (!Number.isFinite(time)) return unchanged;

  const points = normalizeTouches(touches);
  const count = points.length;
  const camera = ctx.camera;

  switch (state.phase) {
    case 'idle': {
      if (count === 0) return unchanged;
      if (count === 1) {
        return {
          state: { phase: 'pending', origin: points[0], startTime: time, maxDistance: 0, lastTap: state.lastTap },
          camera,
          tap: null,
        };
      }
      return { state: startPinch(points, camera, ctx.config, state.lastTap), camera, tap: null };
    }

    case 'pending': {
      if (count === 0) return releasePending(state, time, ctx);
      if (count >= 2) return { state: startPinch(points, camera, ctx.config, state.lastTap), camera, tap: null };
      const maxDistance = Math.max(state.maxDistance, distance(points[0], state.origin));
      if (maxDistance > ctx.config.slopPx) {
        return { state: { phase: 'panning', anchor: points[0], lastTap: state.lastTap }, camera, tap: null };
      }
      if (maxDistance === state.maxDistance) return unchanged;
      return { state: { ...state, maxDistance }, camera, tap: null };
    }

    case 'panning': {
      if (count === 0) return { state: { phase: 'idle', lastTap: state.lastTap }, camera, tap: null };
      if (count >= 2) return { state: startPinch(points, camera, ctx.config, state.lastTap), camera, tap: null };
      const next = panCameraBy(camera, points[0].x - state.anchor.x, points[0].y - state.anchor.y, ctx);
      return { state: { ...state, anchor: points[0] }, camera: next, tap: null };
    }

    case 'pinching': {
      if (count === 0) return { state: { phase: 'idle', lastTap: state.lastTap }, camera, tap: null };
      if (count === 1) {
        // um dedo saiu: continua como arrasto a partir do dedo que ficou (sem salto, sem toque)
        return { state: { phase: 'panning', anchor: points[0], lastTap: state.lastTap }, camera, tap: null };
      }
      const first = points.find((point) => point.id === state.ids[0]);
      const second = points.find((point) => point.id === state.ids[1]);
      if (!first || !second) {
        // par de dedos mudou: recomeça a pinça a partir da câmera atual
        return { state: startPinch(points, camera, ctx.config, state.lastTap), camera, tap: null };
      }
      const scale = distance(first, second) / state.baseDistance;
      const mid = midpoint(first, second);
      // 1) zoom mantendo fixo o ponto do mundo sob o centro inicial dos dedos;
      // 2) acompanha o deslocamento do centro dos dedos (pinça + arrasto ao mesmo tempo).
      const zoomed = zoomAt(state.baseCamera, state.baseCamera.zoom * scale, state.baseMidpoint, ctx.viewport);
      const followed: IslandCamera = {
        ...zoomed,
        centerX: zoomed.centerX - (mid.x - state.baseMidpoint.x) / zoomed.zoom,
        centerY: zoomed.centerY - (mid.y - state.baseMidpoint.y) / zoomed.zoom,
      };
      const bounded = applyBounds(followed, ctx);
      return { state, camera: sameCamera(bounded, camera) ? camera : bounded, tap: null };
    }
  }
}

// ---------------------------------------------------------------------------
// Toque → objeto / célula
// ---------------------------------------------------------------------------

export type SceneSelection = {
  /** Id único da cena (`kind:sourceId`). */
  id: string;
  kind: SceneObjectKind;
  /** Id original do backend (use para abrir o painel do dragão/edifício). */
  sourceId: number;
};

export type TapResolution =
  | { type: 'object'; selection: SceneSelection; object: SceneObject }
  | { type: 'object_not_selectable'; id: string }
  | { type: 'cell'; cell: GridCoordinate }
  | { type: 'none'; reason: 'invalid_input' | 'invalid_viewport' | 'outside_viewport' | 'outside_island' };

export type TapContext = {
  camera: IslandCamera;
  viewport: ViewportSize;
  projection: IslandProjectionConfig;
  layout: IslandGridConfig;
  /** Do fundo para o primeiro plano (saída de `buildRenderables`). */
  renderables: readonly SceneRenderable[];
  selectableKinds?: readonly SceneObjectKind[];
};

export function toSelection(object: SceneObject): SceneSelection {
  return { id: object.id, kind: object.kind, sourceId: object.sourceId };
}

/**
 * Descobre o que um toque (pixel do viewport) atingiu. Fluxo: viewport → mundo (desfaz câmera e
 * zoom) → objeto mais à frente (footprint na grade ou caixa do sprite) → senão célula da grade.
 * O objeto da frente ganha mesmo que não seja selecionável: ele oculta o que está atrás.
 */
export function resolveTap(point: ScreenPoint, ctx: TapContext): TapResolution {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
    return { type: 'none', reason: 'invalid_input' };
  }
  const { viewport } = ctx;
  if (!viewport || !(viewport.width > 0) || !(viewport.height > 0) || !isValidCamera(ctx.camera)) {
    return { type: 'none', reason: 'invalid_viewport' };
  }
  if (point.x < 0 || point.y < 0 || point.x > viewport.width || point.y > viewport.height) {
    return { type: 'none', reason: 'outside_viewport' };
  }

  const world = viewportToWorld(point, ctx.camera, viewport);
  const hitId = pickObjectAt(world, ctx.projection, ctx.renderables);
  if (hitId !== null) {
    const hit = ctx.renderables.find((renderable) => renderable.id === hitId);
    if (hit) {
      const selectable = ctx.selectableKinds ?? DEFAULT_SELECTABLE_KINDS;
      return selectable.includes(hit.object.kind)
        ? { type: 'object', selection: toSelection(hit.object), object: hit.object }
        : { type: 'object_not_selectable', id: hit.id };
    }
  }

  const cell = screenToCell(world, ctx.projection);
  if (cell.x < 0 || cell.y < 0 || cell.x >= ctx.layout.width || cell.y >= ctx.layout.height) {
    return { type: 'none', reason: 'outside_island' };
  }
  return { type: 'cell', cell };
}

// ---------------------------------------------------------------------------
// Estado de seleção
// ---------------------------------------------------------------------------

export type SelectionChange = {
  selection: SceneSelection | null;
  changed: boolean;
};

/**
 * Aplica o resultado de um toque à seleção atual:
 *  - objeto selecionável → seleciona (tocar no já selecionado não gera mudança);
 *  - célula vazia ou mar → limpa (se `clearOnEmptyTap`);
 *  - objeto não selecionável ou entrada inválida → mantém.
 */
export function applyTapToSelection(
  current: SceneSelection | null,
  resolution: TapResolution,
  options: { clearOnEmptyTap?: boolean } = {},
): SelectionChange {
  const clearOnEmptyTap = options.clearOnEmptyTap ?? true;
  if (resolution.type === 'object') {
    const changed = current?.id !== resolution.selection.id;
    return { selection: changed ? resolution.selection : current, changed };
  }
  const empty =
    resolution.type === 'cell' || (resolution.type === 'none' && resolution.reason === 'outside_island');
  if (empty && clearOnEmptyTap && current !== null) return { selection: null, changed: true };
  return { selection: current, changed: false };
}

/** Seleção correspondente a `selectedObjectId`, ou `null` se o objeto não está mais na cena. */
export function reconcileSelection(
  selectedObjectId: string | null,
  renderables: readonly SceneRenderable[],
): SceneSelection | null {
  if (selectedObjectId === null) return null;
  const found = renderables.find((renderable) => renderable.id === selectedObjectId);
  return found ? toSelection(found.object) : null;
}

// ---------------------------------------------------------------------------
// Marcador de seleção (losango)
// ---------------------------------------------------------------------------

/** Lado da View-base quadrada que o mapa afim deforma em paralelogramo. */
export const MARKER_BASE_SIZE_PX = 100;

/**
 * Geometria do marcador no espaço do viewport: uma View `size × size` posicionada em
 * (`left`, `top`) = vértice superior da área, com `transformOrigin` no canto superior esquerdo e
 * `rotate(rotation) skewX(skewX) scaleX(scaleX) scaleY(scaleY)` (ângulos em radianos).
 */
export type FootprintMarker = {
  left: number;
  top: number;
  size: number;
  rotation: number;
  skewX: number;
  scaleX: number;
  scaleY: number;
};

/**
 * Marcador da área ocupada por um objeto, para qualquer câmera (pan, zoom) e rotação. Usa a mesma
 * projeção do resto da cena, então acompanha o objeto exatamente. `null` se footprint ou rotação
 * forem inválidos.
 */
export function getFootprintMarker(
  position: GridPlacement,
  footprint: GridFootprint,
  projection: IslandProjectionConfig,
  camera: IslandCamera,
  viewport: ViewportSize,
  size: number = MARKER_BASE_SIZE_PX,
): FootprintMarker | null {
  const rotated = getRotatedFootprint(footprint, position.rotation ?? 0);
  if (!rotated) return null;
  const parts = decomposeAffine(getFootprintAffine(rotated, projection, camera.zoom, size));
  if (!parts) return null;
  const top = worldToViewport(gridToScreen({ x: position.x, y: position.y }, projection), camera, viewport);
  return { left: top.x, top: top.y, size, ...parts };
}

/** Os quatro cantos que o marcador desenha, no espaço do viewport (verificação e depuração). */
export function getMarkerCorners(marker: FootprintMarker): {
  top: ScreenPoint;
  right: ScreenPoint;
  bottom: ScreenPoint;
  left: ScreenPoint;
} {
  const apply = (x: number, y: number): ScreenPoint => {
    const scaledX = x * marker.scaleX;
    const scaledY = y * marker.scaleY;
    const skewedX = scaledX + Math.tan(marker.skewX) * scaledY;
    return {
      x: marker.left + skewedX * Math.cos(marker.rotation) - scaledY * Math.sin(marker.rotation),
      y: marker.top + skewedX * Math.sin(marker.rotation) + scaledY * Math.cos(marker.rotation),
    };
  };
  return {
    top: apply(0, 0),
    right: apply(marker.size, 0),
    bottom: apply(marker.size, marker.size),
    left: apply(0, marker.size),
  };
}
