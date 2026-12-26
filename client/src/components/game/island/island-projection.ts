/**
 * island-projection.ts — projeção isométrica, câmera, profundidade e picking.
 *
 * Três espaços de coordenadas, nunca misturados:
 *  1. GRADE   — células lógicas (x, y). É o que o backend guarda. Nunca depende de zoom.
 *  2. MUNDO   — pixels da projeção SEM zoom (`gridToScreen`). Contém o desenho da ilha.
 *  3. VIEWPORT — pixels reais do componente, depois de aplicar câmera (centro + zoom).
 *
 * Fórmula obrigatória (grade → mundo):
 *   screenX = originX + (x - y) * (tileWidth  / 2)
 *   screenY = originY + (x + y) * (tileHeight / 2)
 *
 * Com essa fórmula, o ponto inteiro (x, y) é o VÉRTICE SUPERIOR do losango da célula
 * (x, y). A célula cobre [x, x + 1) × [y, y + 1) no espaço contínuo da grade, e seu centro
 * visual é `gridToScreen({ x: x + 0.5, y: y + 0.5 })`.
 *
 * Tudo aqui é puro. As funções de projeção NÃO validam a configuração a cada chamada
 * (caminho quente de renderização); chame `validateProjectionConfig` uma vez ao receber a
 * configuração. As inversas (`screenToGrid` e derivadas) lançam RangeError com configuração
 * inválida, para nunca devolver Infinity/NaN silenciosamente.
 */

import { getRotatedFootprint, type GridCoordinate, type GridFootprint, type GridRotation } from './island-grid.ts';

// ---------------------------------------------------------------------------
// Tipos
// ---------------------------------------------------------------------------

export type IslandProjectionConfig = {
  tileWidth: number;
  tileHeight: number;
  originX: number;
  originY: number;
};

export type ProjectionValidationResult = {
  valid: boolean;
  errors: readonly string[];
};

/** Ponto em pixels (espaço de mundo ou de viewport, conforme o contexto). */
export type ScreenPoint = {
  x: number;
  y: number;
};

/** Ponto CONTÍNUO da grade (aceita frações; usado por `screenToGrid` e por dragões). */
export type GridPoint = {
  x: number;
  y: number;
};

export type GridPlacement = GridPoint & {
  /** Ausente equivale a 0. */
  rotation?: GridRotation;
};

export type WorldRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ScreenBounds = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  center: ScreenPoint;
  /** Vértices do losango/paralelogramo ocupado, no espaço de mundo. */
  vertices: { top: ScreenPoint; right: ScreenPoint; bottom: ScreenPoint; left: ScreenPoint };
};

export type ViewportSize = {
  width: number;
  height: number;
};

export type IslandCamera = {
  zoom: number;
  minZoom: number;
  maxZoom: number;
  /** Ponto do espaço de MUNDO que fica no centro do viewport. */
  centerX: number;
  centerY: number;
};

// ---------------------------------------------------------------------------
// Projeção
// ---------------------------------------------------------------------------

const EPSILON = 1e-9;

/** Normaliza -0 para 0 (evita `-0` em comparações profundas e na interface). */
function noNegativeZero(value: number): number {
  return value === 0 ? 0 : value;
}

export function validateProjectionConfig(config: unknown): ProjectionValidationResult {
  const errors: string[] = [];
  if (typeof config !== 'object' || config === null) {
    return { valid: false, errors: ['A configuração de projeção precisa ser um objeto.'] };
  }
  const { tileWidth, tileHeight, originX, originY } = config as Record<string, unknown>;
  if (typeof tileWidth !== 'number' || !Number.isFinite(tileWidth) || tileWidth <= 0) {
    errors.push('tileWidth precisa ser um número finito maior que zero.');
  }
  if (typeof tileHeight !== 'number' || !Number.isFinite(tileHeight) || tileHeight <= 0) {
    errors.push('tileHeight precisa ser um número finito maior que zero.');
  }
  if (typeof originX !== 'number' || !Number.isFinite(originX)) {
    errors.push('originX precisa ser um número finito.');
  }
  if (typeof originY !== 'number' || !Number.isFinite(originY)) {
    errors.push('originY precisa ser um número finito.');
  }
  return { valid: errors.length === 0, errors };
}

function assertProjectionConfig(config: IslandProjectionConfig): void {
  const result = validateProjectionConfig(config);
  if (!result.valid) throw new RangeError(`Projeção inválida: ${result.errors.join(' ')}`);
}

/** Grade → mundo. Aceita pontos contínuos; `GridPosition` serve (rotation é ignorada). */
export function gridToScreen(position: GridPoint, config: IslandProjectionConfig): ScreenPoint {
  return {
    x: config.originX + (position.x - position.y) * (config.tileWidth / 2),
    y: config.originY + (position.x + position.y) * (config.tileHeight / 2),
  };
}

/** Mundo → grade contínua (inversa exata de `gridToScreen`). */
export function screenToGrid(point: ScreenPoint, config: IslandProjectionConfig): GridPoint {
  assertProjectionConfig(config);
  const u = (point.x - config.originX) / (config.tileWidth / 2);
  const v = (point.y - config.originY) / (config.tileHeight / 2);
  return { x: (u + v) / 2, y: (v - u) / 2 };
}

/**
 * Ponto inteiro da grade mais próximo (arredondamento), ou seja, o vértice superior de
 * célula mais próximo. Para saber QUAL CÉLULA foi tocada use `screenToCell`.
 */
export function screenToNearestGrid(point: ScreenPoint, config: IslandProjectionConfig): GridCoordinate {
  const grid = screenToGrid(point, config);
  return { x: noNegativeZero(Math.round(grid.x)), y: noNegativeZero(Math.round(grid.y)) };
}

/**
 * Célula (inteira) que CONTÉM o ponto — a que serve para toque/clique. Usa `floor` com uma
 * tolerância de 1e-9 para que a projeção de um vértice exato não caia na célula vizinha por
 * erro de ponto flutuante.
 */
export function screenToCell(point: ScreenPoint, config: IslandProjectionConfig): GridCoordinate {
  const grid = screenToGrid(point, config);
  return { x: snapFloor(grid.x), y: snapFloor(grid.y) };
}

function snapFloor(value: number): number {
  const nearest = Math.round(value);
  return noNegativeZero(Math.abs(value - nearest) < EPSILON ? nearest : Math.floor(value));
}

/**
 * Região visual ocupada por um objeto: o paralelogramo da área (já rotacionada) projetado,
 * mais a caixa envolvente. Cálculo exato (vértices projetados), sem aproximações.
 * @throws RangeError se footprint ou rotação forem inválidos.
 */
export function gridToScreenBounds(
  position: GridPlacement,
  footprint: GridFootprint,
  config: IslandProjectionConfig,
): ScreenBounds {
  const rotated = getRotatedFootprint(footprint, position.rotation ?? 0);
  if (!rotated) throw new RangeError('Footprint ou rotação inválidos.');

  const top = gridToScreen({ x: position.x, y: position.y }, config);
  const right = gridToScreen({ x: position.x + rotated.width, y: position.y }, config);
  const bottom = gridToScreen({ x: position.x + rotated.width, y: position.y + rotated.height }, config);
  const left = gridToScreen({ x: position.x, y: position.y + rotated.height }, config);

  const minX = Math.min(top.x, right.x, bottom.x, left.x);
  const maxX = Math.max(top.x, right.x, bottom.x, left.x);
  const minY = Math.min(top.y, right.y, bottom.y, left.y);
  const maxY = Math.max(top.y, right.y, bottom.y, left.y);

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    center: gridToScreen(
      { x: position.x + rotated.width / 2, y: position.y + rotated.height / 2 },
      config,
    ),
    vertices: { top, right, bottom, left },
  };
}

/**
 * Mapa linear 2×2 de uma View-base quadrada (`baseSize` px de lado) para a área ocupada na tela:
 * x' = a·x + c·y;  y' = b·x + d·y. A coluna (a, b) é a imagem do eixo +x da grade e a coluna
 * (c, d) a do eixo +y, já com o zoom aplicado. `rotated` é o footprint depois da rotação.
 */
export type Affine2D = { a: number; b: number; c: number; d: number };

export function getFootprintAffine(
  rotated: GridFootprint,
  config: IslandProjectionConfig,
  zoom: number,
  baseSize: number,
): Affine2D {
  const halfWidth = (config.tileWidth / 2) * zoom;
  const halfHeight = (config.tileHeight / 2) * zoom;
  return {
    a: (halfWidth * rotated.width) / baseSize,
    b: (halfHeight * rotated.width) / baseSize,
    c: (-halfWidth * rotated.height) / baseSize,
    d: (halfHeight * rotated.height) / baseSize,
  };
}

/** M = rotate(rotation) · skewX(skewX) · scale(scaleX, scaleY); ângulos em radianos. */
export type AffineDecomposition = {
  rotation: number;
  skewX: number;
  scaleX: number;
  scaleY: number;
};

/**
 * Decompõe um mapa linear sem reflexão em rotate/skewX/scale (decomposição QR). Existe porque
 * `transform: [{ matrix }]` é traduzido pela React Native Web para um `matrix()` CSS inválido
 * (16 valores); rotate, skewX e scale funcionam igual no Android e na Web. Devolve `null` para
 * mapas degenerados ou com reflexão.
 */
export function decomposeAffine({ a, b, c, d }: Affine2D): AffineDecomposition | null {
  const determinant = a * d - b * c;
  const scaleX = Math.hypot(a, b);
  if (!(scaleX > 0) || !(determinant > 0) || !Number.isFinite(determinant)) return null;
  return {
    rotation: Math.atan2(b, a),
    skewX: Math.atan((a * c + b * d) / determinant),
    scaleX,
    scaleY: determinant / scaleX,
  };
}

/** Retângulo de mundo que contém a ilha inteira (a grade `layout` a partir de 0,0). */
export function getIslandWorldBounds(
  layout: GridFootprint,
  config: IslandProjectionConfig,
): WorldRect {
  const bounds = gridToScreenBounds({ x: 0, y: 0, rotation: 0 }, layout, config);
  return { x: bounds.minX, y: bounds.minY, width: bounds.width, height: bounds.height };
}

// ---------------------------------------------------------------------------
// Câmera (zoom e centro vivem aqui; a grade nunca os vê)
// ---------------------------------------------------------------------------

/** Valores iniciais de conveniência. NÃO são calibrados contra o jogo original. */
export const DEFAULT_MIN_ZOOM = 0.5;
export const DEFAULT_MAX_ZOOM = 3;
export const DEFAULT_ZOOM_STEP = 1.25;

export function clampZoom(zoom: number, minZoom: number, maxZoom: number): number {
  if (!Number.isFinite(zoom)) return minZoom;
  return Math.min(maxZoom, Math.max(minZoom, zoom));
}

export function isValidCamera(camera: unknown): camera is IslandCamera {
  if (typeof camera !== 'object' || camera === null) return false;
  const { zoom, minZoom, maxZoom, centerX, centerY } = camera as Record<string, unknown>;
  return (
    typeof zoom === 'number' && Number.isFinite(zoom) &&
    typeof minZoom === 'number' && Number.isFinite(minZoom) && minZoom > 0 &&
    typeof maxZoom === 'number' && Number.isFinite(maxZoom) && maxZoom >= minZoom &&
    zoom >= minZoom && zoom <= maxZoom &&
    typeof centerX === 'number' && Number.isFinite(centerX) &&
    typeof centerY === 'number' && Number.isFinite(centerY)
  );
}

/**
 * Cria uma câmera válida. O zoom inicial é limitado a [minZoom, maxZoom].
 * @throws RangeError se os limites ou o centro forem inválidos.
 */
export function createIslandCamera(init: Partial<IslandCamera> = {}): IslandCamera {
  const minZoom = init.minZoom ?? DEFAULT_MIN_ZOOM;
  const maxZoom = init.maxZoom ?? DEFAULT_MAX_ZOOM;
  const centerX = init.centerX ?? 0;
  const centerY = init.centerY ?? 0;
  if (!Number.isFinite(minZoom) || minZoom <= 0 || !Number.isFinite(maxZoom) || maxZoom < minZoom) {
    throw new RangeError('minZoom precisa ser > 0 e maxZoom >= minZoom.');
  }
  if (!Number.isFinite(centerX) || !Number.isFinite(centerY)) {
    throw new RangeError('O centro da câmera precisa ser finito.');
  }
  return {
    zoom: clampZoom(init.zoom ?? 1, minZoom, maxZoom),
    minZoom,
    maxZoom,
    centerX,
    centerY,
  };
}

/** Novo zoom limitado aos extremos da câmera. Entrada não finita devolve a câmera sem mudança. */
export function setZoom(camera: IslandCamera, zoom: number): IslandCamera {
  if (!Number.isFinite(zoom)) return { ...camera };
  return { ...camera, zoom: clampZoom(zoom, camera.minZoom, camera.maxZoom) };
}

export function zoomIn(camera: IslandCamera, step: number = DEFAULT_ZOOM_STEP): IslandCamera {
  return setZoom(camera, camera.zoom * step);
}

export function zoomOut(camera: IslandCamera, step: number = DEFAULT_ZOOM_STEP): IslandCamera {
  return setZoom(camera, camera.zoom / step);
}

/** Mundo → viewport. */
export function worldToViewport(point: ScreenPoint, camera: IslandCamera, viewport: ViewportSize): ScreenPoint {
  return {
    x: (point.x - camera.centerX) * camera.zoom + viewport.width / 2,
    y: (point.y - camera.centerY) * camera.zoom + viewport.height / 2,
  };
}

/** Viewport → mundo (inversa exata de `worldToViewport`). */
export function viewportToWorld(point: ScreenPoint, camera: IslandCamera, viewport: ViewportSize): ScreenPoint {
  return {
    x: (point.x - viewport.width / 2) / camera.zoom + camera.centerX,
    y: (point.y - viewport.height / 2) / camera.zoom + camera.centerY,
  };
}

/**
 * Muda o zoom mantendo fixo o ponto do mundo que está sob `anchor` (pixel do viewport).
 * É a operação que um gesto de pinça vai chamar; a mesma função serve para botões de zoom
 * passando o centro do viewport como âncora.
 */
export function zoomAt(
  camera: IslandCamera,
  zoom: number,
  anchor: ScreenPoint,
  viewport: ViewportSize,
): IslandCamera {
  if (!Number.isFinite(zoom)) return { ...camera };
  const anchored = viewportToWorld(anchor, camera, viewport);
  const nextZoom = clampZoom(zoom, camera.minZoom, camera.maxZoom);
  return {
    ...camera,
    zoom: nextZoom,
    centerX: anchored.x - (anchor.x - viewport.width / 2) / nextZoom,
    centerY: anchored.y - (anchor.y - viewport.height / 2) / nextZoom,
  };
}

/**
 * Mantém a área visível dentro da ilha (`bounds` + `padding`, em pixels de mundo). Se a
 * ilha, naquele eixo, cabe inteira no viewport, a câmera centraliza a ilha nesse eixo.
 */
export function clampCameraToBounds(
  camera: IslandCamera,
  viewport: ViewportSize,
  bounds: WorldRect,
  padding = 0,
): IslandCamera {
  if (!(viewport.width > 0) || !(viewport.height > 0)) return { ...camera };
  const clampAxis = (center: number, start: number, size: number, viewSize: number): number => {
    const lo = start - padding;
    const hi = start + size + padding;
    const half = viewSize / (2 * camera.zoom);
    if (hi - lo <= 2 * half) return (lo + hi) / 2;
    return Math.min(hi - half, Math.max(lo + half, center));
  };
  return {
    ...camera,
    centerX: clampAxis(camera.centerX, bounds.x, bounds.width, viewport.width),
    centerY: clampAxis(camera.centerY, bounds.y, bounds.height, viewport.height),
  };
}

// ---------------------------------------------------------------------------
// Profundidade de renderização (≠ coordenada lógica)
// ---------------------------------------------------------------------------

export type DepthSortable = {
  id: string;
  position: GridPlacement;
  footprint: GridFootprint;
  /** Camadas menores são desenhadas antes (ex.: chão = 0, objetos em pé = 1). Padrão 0. */
  layer?: number;
  /** Ajuste fino somado à profundidade (ponto de ancoragem visual do sprite). Padrão 0. */
  depthBias?: number;
};

/** Profundidade básica do briefing: `x + y`. */
export function getIsometricDepth(position: GridPoint): number {
  return position.x + position.y;
}

/**
 * Profundidade da CÉLULA MAIS À FRENTE do objeto: (x + w − 1) + (y + h − 1), com o footprint
 * já rotacionado. Para 1×1 é exatamente `x + y`. Objetos grandes precisam disso: um prédio
 * 6×1 em (0,2) tem âncora 2, mas sua ponta da frente está em profundidade 7 — usar só a
 * âncora o desenharia por baixo de objetos que estão atrás dele.
 */
export function getFootprintFrontDepth(position: GridPlacement, footprint: GridFootprint): number {
  const rotated = getRotatedFootprint(footprint, position.rotation ?? 0) ?? { width: 1, height: 1 };
  return position.x + rotated.width - 1 + (position.y + rotated.height - 1);
}

/**
 * Ordem total e determinística (menor = desenhado primeiro / mais ao fundo):
 *   1. `layer`;  2. profundidade da frente + `depthBias`;  3. profundidade da âncora (x + y);
 *   4. `x`;  5. `id` (comparação de código, sem locale).
 */
export function compareByDepth(a: DepthSortable, b: DepthSortable): number {
  const layer = (a.layer ?? 0) - (b.layer ?? 0);
  if (layer !== 0) return layer;

  const depthA = getFootprintFrontDepth(a.position, a.footprint) + (a.depthBias ?? 0);
  const depthB = getFootprintFrontDepth(b.position, b.footprint) + (b.depthBias ?? 0);
  if (depthA !== depthB) return depthA - depthB;

  const anchor = getIsometricDepth(a.position) - getIsometricDepth(b.position);
  if (anchor !== 0) return anchor;

  if (a.position.x !== b.position.x) return a.position.x - b.position.x;
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

/**
 * Cópia ordenada do fundo para a frente. Não altera a lista nem os objetos recebidos.
 * Limitação: ordenação por chave escalar é a heurística padrão para isometria com grade,
 * correta para objetos que não se sobrepõem na grade; não resolve ciclos de oclusão
 * entre sprites altos e largos (isso exigiria ordenação topológica).
 */
export function sortByDepth<T extends DepthSortable>(items: readonly T[]): T[] {
  return [...items].sort(compareByDepth);
}

// ---------------------------------------------------------------------------
// Picking (toque → objeto), 100% matemático e independente do sprite
// ---------------------------------------------------------------------------

export type PickCandidate = {
  id: string;
  position: GridPlacement;
  footprint: GridFootprint;
  /** Retângulo do sprite no espaço de MUNDO, se houver sprite carregado. */
  spriteRect?: WorldRect | null;
};

export function isPointInWorldRect(point: ScreenPoint, rect: WorldRect): boolean {
  return (
    point.x >= rect.x && point.x <= rect.x + rect.width &&
    point.y >= rect.y && point.y <= rect.y + rect.height
  );
}

/**
 * Objeto tocado em `worldPoint`. `candidatesBackToFront` deve vir de `sortByDepth`: a busca
 * percorre do primeiro plano para o fundo e devolve o primeiro acerto. Há acerto se o ponto
 * está dentro da área do footprint na grade OU dentro do retângulo do sprite.
 *
 * Limitação: o retângulo do sprite é uma caixa, não o contorno de pixels; cantos
 * transparentes de um sprite de primeiro plano também capturam o toque.
 */
export function pickObjectAt(
  worldPoint: ScreenPoint,
  config: IslandProjectionConfig,
  candidatesBackToFront: readonly PickCandidate[],
): string | null {
  const grid = screenToGrid(worldPoint, config);
  for (let index = candidatesBackToFront.length - 1; index >= 0; index -= 1) {
    const candidate = candidatesBackToFront[index];
    const rotated = getRotatedFootprint(candidate.footprint, candidate.position.rotation ?? 0);
    if (rotated) {
      const { x, y } = candidate.position;
      if (grid.x >= x && grid.x < x + rotated.width && grid.y >= y && grid.y < y + rotated.height) {
        return candidate.id;
      }
    }
    if (candidate.spriteRect && isPointInWorldRect(worldPoint, candidate.spriteRect)) {
      return candidate.id;
    }
  }
  return null;
}
