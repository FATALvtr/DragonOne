import test from 'node:test';
import assert from 'node:assert/strict';

import {
  clampCameraToBounds,
  clampZoom,
  compareByDepth,
  createIslandCamera,
  decomposeAffine,
  getFootprintAffine,
  getFootprintFrontDepth,
  getIsometricDepth,
  getIslandWorldBounds,
  gridToScreen,
  gridToScreenBounds,
  isValidCamera,
  pickObjectAt,
  screenToCell,
  screenToGrid,
  screenToNearestGrid,
  setZoom,
  sortByDepth,
  validateProjectionConfig,
  viewportToWorld,
  worldToViewport,
  zoomAt,
  zoomIn,
  zoomOut,
} from '../src/components/game/island/island-projection.ts';

const CONFIG = { tileWidth: 128, tileHeight: 64, originX: 500, originY: 100 };
const ODD = { tileWidth: 97, tileHeight: 53.5, originX: -13.25, originY: 7.125 };
const close = (actual, expected, tolerance = 1e-9, label = '') =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label} ${actual} !≈ ${expected}`);

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

// 8. Grade → tela -------------------------------------------------------------

test('gridToScreen aplica exatamente a fórmula do briefing', () => {
  assert.deepEqual(gridToScreen({ x: 0, y: 0 }, CONFIG), { x: 500, y: 100 });
  assert.deepEqual(gridToScreen({ x: 1, y: 0 }, CONFIG), { x: 564, y: 132 });
  assert.deepEqual(gridToScreen({ x: 0, y: 1 }, CONFIG), { x: 436, y: 132 });
  assert.deepEqual(gridToScreen({ x: 2, y: 3 }, CONFIG), { x: 436, y: 260 });
  assert.deepEqual(gridToScreen({ x: 3, y: 3, rotation: 90 }, CONFIG), { x: 500, y: 292 });
  // vale para frações (dragões) e para a origem arbitrária
  assert.deepEqual(gridToScreen({ x: 0.5, y: 0.5 }, CONFIG), { x: 500, y: 132 });
  const p = gridToScreen({ x: 4, y: 1 }, ODD);
  close(p.x, -13.25 + 3 * (97 / 2));
  close(p.y, 7.125 + 5 * (53.5 / 2));
});

// 9. Tela → grade -------------------------------------------------------------

test('screenToGrid implementa a transformação inversa do briefing', () => {
  assert.deepEqual(screenToGrid({ x: 500, y: 100 }, CONFIG), { x: 0, y: 0 });
  assert.deepEqual(screenToGrid({ x: 564, y: 132 }, CONFIG), { x: 1, y: 0 });
  assert.deepEqual(screenToGrid({ x: 436, y: 132 }, CONFIG), { x: 0, y: 1 });
  assert.deepEqual(screenToGrid({ x: 436, y: 260 }, CONFIG), { x: 2, y: 3 });
  assert.throws(() => screenToGrid({ x: 0, y: 0 }, { ...CONFIG, tileWidth: 0 }), RangeError);
});

test('screenToNearestGrid arredonda para o ponto inteiro mais próximo e nunca devolve -0', () => {
  assert.deepEqual(screenToNearestGrid({ x: 500 + 3, y: 100 + 2 }, CONFIG), { x: 0, y: 0 });
  assert.deepEqual(screenToNearestGrid({ x: 564 - 5, y: 132 + 4 }, CONFIG), { x: 1, y: 0 });
  const origin = screenToNearestGrid({ x: 500, y: 100 }, CONFIG);
  assert.ok(Object.is(origin.x, 0) && Object.is(origin.y, 0));
  const tiny = screenToNearestGrid({ x: 500 - 0.001, y: 100 - 0.001 }, CONFIG);
  assert.ok(Object.is(tiny.x, 0) && Object.is(tiny.y, 0));
});

test('screenToCell devolve a célula que CONTÉM o ponto (centro, bordas e vértices)', () => {
  for (const [x, y] of [[0, 0], [3, 5], [7, 2], [12, 12]]) {
    const center = gridToScreen({ x: x + 0.5, y: y + 0.5 }, CONFIG);
    assert.deepEqual(screenToCell(center, CONFIG), { x, y });
    const inside = gridToScreen({ x: x + 0.99, y: y + 0.01 }, CONFIG);
    assert.deepEqual(screenToCell(inside, CONFIG), { x, y });
    // o vértice superior exato pertence à própria célula (sem cair na vizinha por ponto flutuante)
    assert.deepEqual(screenToCell(gridToScreen({ x, y }, ODD), ODD), { x, y });
  }
  assert.deepEqual(screenToCell(gridToScreen({ x: -0.5, y: 0.5 }, CONFIG), CONFIG), { x: -1, y: 0 });
});

// 10. Precisão da inversa -----------------------------------------------------

test('grade → tela → grade é reversível dentro da precisão numérica', () => {
  let worst = 0;
  for (const config of [CONFIG, ODD, { tileWidth: 3.3, tileHeight: 1.7, originX: 1e4, originY: -1e4 }]) {
    for (let x = -50; x <= 250; x += 7.3) {
      for (let y = -50; y <= 250; y += 5.9) {
        const back = screenToGrid(gridToScreen({ x, y }, config), config);
        worst = Math.max(worst, Math.abs(back.x - x), Math.abs(back.y - y));
      }
    }
  }
  assert.ok(worst < 1e-9, `erro máximo ${worst}`);

  for (let x = 0; x < 60; x += 1) {
    for (let y = 0; y < 60; y += 1) {
      assert.deepEqual(screenToNearestGrid(gridToScreen({ x, y }, ODD), ODD), { x, y });
      assert.deepEqual(screenToCell(gridToScreen({ x: x + 0.5, y: y + 0.5 }, ODD), ODD), { x, y });
    }
  }
});

test('validateProjectionConfig exige tamanhos finitos e positivos e origem finita', () => {
  assert.deepEqual(validateProjectionConfig(CONFIG), { valid: true, errors: [] });
  assert.deepEqual(validateProjectionConfig({ ...CONFIG, originX: 0, originY: -20 }).valid, true);
  for (const bad of [
    { ...CONFIG, tileWidth: 0 },
    { ...CONFIG, tileHeight: -1 },
    { ...CONFIG, tileWidth: Number.NaN },
    { ...CONFIG, tileHeight: Number.POSITIVE_INFINITY },
    { ...CONFIG, originX: Number.NaN },
    { ...CONFIG, originY: '10' },
    { tileWidth: 10, tileHeight: 5 },
    null,
    undefined,
    42,
  ]) {
    assert.equal(validateProjectionConfig(bad).valid, false, JSON.stringify(bad));
    assert.ok(validateProjectionConfig(bad).errors.length > 0);
  }
});

test('gridToScreenBounds é exato e respeita a rotação', () => {
  const one = gridToScreenBounds({ x: 0, y: 0 }, { width: 1, height: 1 }, CONFIG);
  assert.deepEqual(one.vertices.top, { x: 500, y: 100 });
  assert.deepEqual(one.vertices.right, { x: 564, y: 132 });
  assert.deepEqual(one.vertices.bottom, { x: 500, y: 164 });
  assert.deepEqual(one.vertices.left, { x: 436, y: 132 });
  assert.equal(one.width, 128);
  assert.equal(one.height, 64);
  assert.deepEqual(one.center, { x: 500, y: 132 });

  const wide = gridToScreenBounds({ x: 2, y: 1, rotation: 0 }, { width: 3, height: 2 }, CONFIG);
  const turned = gridToScreenBounds({ x: 2, y: 1, rotation: 90 }, { width: 2, height: 3 }, CONFIG);
  assert.deepEqual(wide, turned);
  assert.equal(wide.minX, wide.vertices.left.x);
  assert.equal(wide.maxX, wide.vertices.right.x);
  assert.equal(wide.minY, wide.vertices.top.y);
  assert.equal(wide.maxY, wide.vertices.bottom.y);
  assert.equal(wide.width, (3 + 2) * 64);
  assert.equal(wide.height, (3 + 2) * 32);

  assert.throws(() => gridToScreenBounds({ x: 0, y: 0 }, { width: 0, height: 1 }, CONFIG), RangeError);
  assert.throws(() => gridToScreenBounds({ x: 0, y: 0, rotation: 45 }, { width: 1, height: 1 }, CONFIG), RangeError);

  const island = getIslandWorldBounds({ width: 4, height: 3 }, CONFIG);
  assert.deepEqual(island, { x: 500 - 3 * 64, y: 100, width: 7 * 64, height: 7 * 32 });
});

// 11. Zoom sem alterar coordenadas lógicas -----------------------------------

test('o zoom nunca altera as coordenadas lógicas (entradas congeladas, ida e volta exatas)', () => {
  const objects = deepFreeze([
    { id: 'a', position: { x: 0, y: 0, rotation: 0 } },
    { id: 'b', position: { x: 7, y: 3, rotation: 90 } },
    { id: 'c', position: { x: 12, y: 19, rotation: 270 } },
  ]);
  const snapshot = JSON.stringify(objects);
  const viewport = { width: 390, height: 844 };
  let camera = createIslandCamera({ centerX: 500, centerY: 300 });

  const zooms = [0.5, 0.75, 1, 1.3, 2, 3];
  for (const zoom of zooms) {
    camera = setZoom(camera, zoom);
    for (const object of objects) {
      const world = gridToScreen(object.position, CONFIG);
      const view = worldToViewport(world, camera, viewport);
      const worldBack = viewportToWorld(view, camera, viewport);
      close(worldBack.x, world.x, 1e-9);
      close(worldBack.y, world.y, 1e-9);
      assert.deepEqual(screenToCell({ x: worldBack.x + 1e-7, y: worldBack.y + 1e-7 }, CONFIG), {
        x: object.position.x,
        y: object.position.y,
      });
    }
  }
  assert.equal(JSON.stringify(objects), snapshot);
  assert.equal(camera.zoom, 3);
});

test('mesma projeção durante o zoom: distâncias escalam linearmente e a razão tileHeight/tileWidth se mantém', () => {
  const viewport = { width: 800, height: 600 };
  const base = createIslandCamera({ zoom: 1, centerX: 400, centerY: 200 });
  const zoomed = setZoom(base, 2.5);
  const a = gridToScreen({ x: 3, y: 4 }, CONFIG);
  const b = gridToScreen({ x: 4, y: 4 }, CONFIG);
  const [a1, b1] = [a, b].map((p) => worldToViewport(p, base, viewport));
  const [a2, b2] = [a, b].map((p) => worldToViewport(p, zoomed, viewport));
  close(b2.x - a2.x, (b1.x - a1.x) * 2.5);
  close(b2.y - a2.y, (b1.y - a1.y) * 2.5);
  close((b2.y - a2.y) / (b2.x - a2.x), CONFIG.tileHeight / CONFIG.tileWidth);
});

test('câmera: createIslandCamera, clampZoom, setZoom, zoomIn e zoomOut respeitam os limites', () => {
  const camera = createIslandCamera();
  assert.deepEqual(camera, { zoom: 1, minZoom: 0.5, maxZoom: 3, centerX: 0, centerY: 0 });
  assert.equal(isValidCamera(camera), true);
  assert.equal(createIslandCamera({ zoom: 99 }).zoom, 3);
  assert.equal(createIslandCamera({ zoom: 0.01 }).zoom, 0.5);
  assert.throws(() => createIslandCamera({ minZoom: 0 }), RangeError);
  assert.throws(() => createIslandCamera({ minZoom: 2, maxZoom: 1 }), RangeError);
  assert.throws(() => createIslandCamera({ centerX: Number.NaN }), RangeError);

  assert.equal(clampZoom(5, 0.5, 3), 3);
  assert.equal(clampZoom(0.1, 0.5, 3), 0.5);
  assert.equal(clampZoom(2, 0.5, 3), 2);
  assert.equal(clampZoom(Number.NaN, 0.5, 3), 0.5);

  const frozen = deepFreeze(createIslandCamera({ zoom: 2 }));
  assert.equal(setZoom(frozen, 99).zoom, 3);
  assert.equal(setZoom(frozen, Number.NaN).zoom, 2);
  assert.equal(zoomIn(frozen).zoom, 2.5);
  assert.equal(zoomOut(frozen).zoom, 1.6);
  assert.equal(zoomIn(createIslandCamera({ zoom: 3 })).zoom, 3);
  assert.equal(zoomOut(createIslandCamera({ zoom: 0.5 })).zoom, 0.5);
  assert.equal(frozen.zoom, 2);

  assert.equal(isValidCamera({ ...camera, zoom: 10 }), false);
  assert.equal(isValidCamera({ ...camera, minZoom: 0 }), false);
  assert.equal(isValidCamera(null), false);
});

test('zoomAt mantém fixo o ponto do mundo sob o dedo (base da pinça)', () => {
  const viewport = { width: 400, height: 700 };
  const camera = createIslandCamera({ zoom: 1, centerX: 500, centerY: 250 });
  const anchor = { x: 90, y: 510 };
  const before = viewportToWorld(anchor, camera, viewport);
  for (const zoom of [0.6, 1.7, 3, 9]) {
    const next = zoomAt(camera, zoom, anchor, viewport);
    assert.equal(next.zoom, Math.min(3, zoom));
    const after = viewportToWorld(anchor, next, viewport);
    close(after.x, before.x, 1e-9);
    close(after.y, before.y, 1e-9);
  }
  const center = { x: 200, y: 350 };
  const centered = zoomAt(camera, 2, center, viewport);
  assert.equal(centered.centerX, camera.centerX);
  assert.equal(centered.centerY, camera.centerY);
});

test('clampCameraToBounds mantém a área visível dentro da ilha e centraliza o que cabe', () => {
  const bounds = getIslandWorldBounds({ width: 20, height: 20 }, CONFIG);
  const viewport = { width: 400, height: 400 };
  const camera = createIslandCamera({ zoom: 1, centerX: 100000, centerY: -100000 });
  const clamped = clampCameraToBounds(camera, viewport, bounds);
  assert.equal(clamped.centerX, bounds.x + bounds.width - 200);
  assert.equal(clamped.centerY, bounds.y + 200);
  assert.equal(camera.centerX, 100000);

  const inside = createIslandCamera({ zoom: 1, centerX: bounds.x + bounds.width / 2, centerY: bounds.y + bounds.height / 2 });
  assert.deepEqual(clampCameraToBounds(inside, viewport, bounds), inside);

  const tiny = getIslandWorldBounds({ width: 1, height: 1 }, CONFIG);
  const small = clampCameraToBounds(createIslandCamera({ centerX: 9999, centerY: 9999 }), viewport, tiny);
  assert.equal(small.centerX, tiny.x + tiny.width / 2);
  assert.equal(small.centerY, tiny.y + tiny.height / 2);

  const padded = clampCameraToBounds(camera, viewport, bounds, 50);
  assert.equal(padded.centerX, bounds.x + bounds.width + 50 - 200);

  assert.deepEqual(clampCameraToBounds(camera, { width: 0, height: 0 }, bounds), camera);
});

// 12. Ordenação de profundidade ----------------------------------------------

const item = (id, x, y, width = 1, height = 1, extra = {}) => ({
  id,
  position: { x, y, rotation: 0 },
  footprint: { width, height },
  ...extra,
});

test('profundidade básica é x + y; para 1×1 a frente coincide com a âncora', () => {
  assert.equal(getIsometricDepth({ x: 3, y: 4 }), 7);
  assert.equal(getFootprintFrontDepth({ x: 3, y: 4 }, { width: 1, height: 1 }), 7);
  assert.equal(getFootprintFrontDepth({ x: 3, y: 4, rotation: 0 }, { width: 2, height: 3 }), 3 + 1 + 4 + 2);
  assert.equal(getFootprintFrontDepth({ x: 3, y: 4, rotation: 90 }, { width: 2, height: 3 }), 3 + 2 + 4 + 1);
});

test('sortByDepth desenha o fundo antes do primeiro plano', () => {
  const sorted = sortByDepth([item('front', 5, 5), item('back', 0, 0), item('mid', 2, 3)]);
  assert.deepEqual(sorted.map((i) => i.id), ['back', 'mid', 'front']);
});

test('desempate é determinístico e independe da ordem de entrada', () => {
  const items = [
    item('d', 2, 2),
    item('a', 3, 1),
    item('c', 1, 3),
    item('b', 4, 0),
    item('e', 0, 4),
    item('f', 2, 2, 1, 1, { depthBias: 0 }),
  ];
  const expected = sortByDepth(items).map((i) => i.id);
  // mesma profundidade (4): ordem por x e, no empate de x, por id
  assert.deepEqual(expected, ['e', 'c', 'd', 'f', 'a', 'b']);
  const permutations = [
    [...items].reverse(),
    [items[3], items[0], items[5], items[1], items[4], items[2]],
    [items[2], items[4], items[1], items[5], items[0], items[3]],
  ];
  for (const permutation of permutations) {
    assert.deepEqual(sortByDepth(permutation).map((i) => i.id), expected);
  }
  assert.equal(compareByDepth(items[0], items[0]), 0);
});

test('o footprint conta: um prédio largo não cobre objetos que estão atrás dele', () => {
  const wide = item('wide', 0, 2, 6, 1);
  const behind = item('behind', 5, 1);
  const ahead = item('ahead', 5, 3);
  assert.deepEqual(sortByDepth([wide, ahead, behind]).map((i) => i.id), ['behind', 'wide', 'ahead']);
  // usar só x + y da âncora inverteria 'behind' e 'wide'
  assert.ok(getIsometricDepth(wide.position) < getIsometricDepth(behind.position));
});

test('camada e ajuste de profundidade (âncora do sprite) têm precedência esperada', () => {
  const floor = item('floor', 9, 9, 1, 1, { layer: 0 });
  const dragon = item('dragon', 1, 1, 1, 1, { layer: 1 });
  assert.deepEqual(sortByDepth([dragon, floor]).map((i) => i.id), ['floor', 'dragon']);

  const a = item('a', 2, 2, 1, 1, { layer: 1 });
  const b = item('b', 3, 2, 1, 1, { layer: 1, depthBias: -5 });
  assert.deepEqual(sortByDepth([a, b]).map((i) => i.id), ['b', 'a']);
});

test('sortByDepth não altera a lista nem os objetos recebidos', () => {
  const input = deepFreeze([item('b', 5, 5), item('a', 0, 0)]);
  const output = sortByDepth(input);
  assert.deepEqual(input.map((i) => i.id), ['b', 'a']);
  assert.notEqual(output, input);
  assert.equal(output[0], input[1]);
});

test('profundidade visual não altera a posição lógica', () => {
  const objects = deepFreeze([item('a', 4, 1), item('b', 1, 4), item('c', 0, 0)]);
  const before = JSON.stringify(objects.map((o) => o.position));
  sortByDepth(objects);
  assert.equal(JSON.stringify(objects.map((o) => o.position)), before);
});

test('pickObjectAt escolhe o primeiro plano, usa o footprint e o retângulo do sprite', () => {
  const candidates = sortByDepth([
    item('back', 2, 2, 2, 2),
    item('front', 3, 3, 1, 1),
  ]);
  const centerOf = (x, y) => gridToScreen({ x: x + 0.5, y: y + 0.5 }, CONFIG);

  assert.equal(pickObjectAt(centerOf(2, 2), CONFIG, candidates), 'back');
  assert.equal(pickObjectAt(centerOf(3, 3), CONFIG, candidates), 'front');
  assert.equal(pickObjectAt(centerOf(8, 8), CONFIG, candidates), null);

  // rotação: 3×1 em rotação 90 ocupa 1×3
  const rotated = [{ id: 'r', position: { x: 0, y: 0, rotation: 90 }, footprint: { width: 3, height: 1 } }];
  assert.equal(pickObjectAt(centerOf(0, 2), CONFIG, rotated), 'r');
  assert.equal(pickObjectAt(centerOf(2, 0), CONFIG, rotated), null);

  // toque na parte alta do sprite (acima da área lógica) ainda seleciona o objeto
  const tall = [
    { id: 't', position: { x: 4, y: 4, rotation: 0 }, footprint: { width: 1, height: 1 },
      spriteRect: { x: 480, y: 200, width: 100, height: 200 } },
  ];
  assert.equal(pickObjectAt({ x: 530, y: 220 }, CONFIG, tall), 't');
  assert.equal(pickObjectAt({ x: 700, y: 220 }, CONFIG, tall), null);
});

// Losango de seleção: mapa afim portável (rotate · skewX · scale) -------------

test('decomposeAffine recompõe o mapa e leva os cantos da View-base aos vértices projetados', () => {
  const base = 100;
  const rotate = (t, [x, y]) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)];
  for (const config of [CONFIG, ODD]) {
    for (const zoom of [0.5, 1, 2.25, 3]) {
      for (const [width, height, rotation] of [[1, 1, 0], [3, 2, 0], [3, 2, 90], [1, 5, 270], [4, 4, 180]]) {
        const rotated = rotation === 90 || rotation === 270 ? { width: height, height: width } : { width, height };
        const affine = getFootprintAffine(rotated, config, zoom, base);
        const parts = decomposeAffine(affine);
        assert.ok(parts, 'mapa não degenerado');

        // recomposição R(θ) · SkewX(φ) · S(sx, sy) aplicada a um vetor local
        const apply = ([x, y]) => {
          const scaled = [x * parts.scaleX, y * parts.scaleY];
          const skewed = [scaled[0] + Math.tan(parts.skewX) * scaled[1], scaled[1]];
          return rotate(parts.rotation, skewed);
        };
        const corners = gridToScreenBounds({ x: 6, y: 9, rotation }, { width, height }, config).vertices;
        const topLeft = corners.top;
        const expected = {
          right: [(corners.right.x - topLeft.x) * zoom, (corners.right.y - topLeft.y) * zoom],
          bottom: [(corners.bottom.x - topLeft.x) * zoom, (corners.bottom.y - topLeft.y) * zoom],
          left: [(corners.left.x - topLeft.x) * zoom, (corners.left.y - topLeft.y) * zoom],
        };
        const got = { right: apply([base, 0]), bottom: apply([base, base]), left: apply([0, base]) };
        for (const key of Object.keys(expected)) {
          close(got[key][0], expected[key][0], 1e-8, `${key}.x`);
          close(got[key][1], expected[key][1], 1e-8, `${key}.y`);
        }
        close(apply([0, 0])[0], 0);
        close(apply([0, 0])[1], 0);
      }
    }
  }
});

test('decomposeAffine rejeita mapas degenerados ou com reflexão', () => {
  assert.equal(decomposeAffine({ a: 0, b: 0, c: 1, d: 1 }), null);
  assert.equal(decomposeAffine({ a: 1, b: 0, c: 2, d: 0 }), null);
  assert.equal(decomposeAffine({ a: 1, b: 0, c: 0, d: -1 }), null);
  assert.equal(decomposeAffine({ a: Number.NaN, b: 0, c: 0, d: 1 }), null);
  const unit = decomposeAffine({ a: 2, b: 0, c: 0, d: 3 });
  assert.deepEqual(unit, { rotation: 0, skewX: 0, scaleX: 2, scaleY: 3 });
});
