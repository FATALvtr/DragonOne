import test from 'node:test';
import assert from 'node:assert/strict';

import {
  canPlaceObject,
  createIslandGrid,
  getFootprintRect,
  getOccupiedCells,
  getRotatedFootprint,
  isInsideGrid,
  isValidGridConfig,
  MAX_GRID_CELLS,
  normalizeFootprint,
  normalizeGridPosition,
  placeObject,
  removeObject,
  resolveIslandLayout,
} from '../src/components/game/island/island-grid.ts';

const pos = (x, y, rotation = 0) => ({ x, y, rotation });
const fp = (width, height) => ({ width, height });
const occ = (id, x, y, width, height, rotation = 0) => ({
  id,
  kind: 'building',
  position: pos(x, y, rotation),
  footprint: fp(width, height),
});

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

// 1. Criação de grade ---------------------------------------------------------

test('createIslandGrid cria matriz [y][x] com coordenadas e células livres e independentes', () => {
  const grid = createIslandGrid({ width: 4, height: 3 });
  assert.equal(grid.length, 3);
  assert.ok(grid.every((row) => row.length === 4));
  for (let y = 0; y < 3; y += 1) {
    for (let x = 0; x < 4; x += 1) {
      assert.deepEqual(grid[y][x], { x, y, occupantId: null });
    }
  }
  grid[0][0].occupantId = 'a';
  assert.equal(grid[0][1].occupantId, null);
  assert.equal(grid[1][0].occupantId, null);
  assert.deepEqual(createIslandGrid({ width: 1, height: 1 }), [[{ x: 0, y: 0, occupantId: null }]]);
});

// 2. Dimensões inválidas ------------------------------------------------------

test('dimensões inválidas são rejeitadas em createIslandGrid e em canPlaceObject', () => {
  const bad = [
    { width: 0, height: 5 },
    { width: 5, height: 0 },
    { width: -1, height: 5 },
    { width: 5, height: -3 },
    { width: 2.5, height: 5 },
    { width: 5, height: 1.1 },
    { width: Number.NaN, height: 5 },
    { width: 5, height: Number.POSITIVE_INFINITY },
    { width: '5', height: 5 },
    { width: 5 },
    null,
    undefined,
  ];
  for (const config of bad) {
    assert.equal(isValidGridConfig(config), false, JSON.stringify(config));
    assert.throws(() => createIslandGrid(config), RangeError, JSON.stringify(config));
    assert.equal(canPlaceObject(pos(0, 0), fp(1, 1), config, []).reason, 'invalid_config');
    assert.equal(isInsideGrid(pos(0, 0), fp(1, 1), config), false);
  }
  assert.throws(() => createIslandGrid({ width: MAX_GRID_CELLS, height: 2 }), RangeError);
});

test('footprint inválido é rejeitado', () => {
  const config = { width: 10, height: 10 };
  for (const footprint of [fp(0, 1), fp(1, 0), fp(-1, 1), fp(1.5, 1), fp(Number.NaN, 1), null, undefined]) {
    assert.equal(canPlaceObject(pos(0, 0), footprint, config, []).reason, 'invalid_footprint');
    assert.equal(isInsideGrid(pos(0, 0), footprint, config), false);
    assert.deepEqual(getOccupiedCells(pos(0, 0), footprint), []);
  }
});

// 3. Posições negativas e não inteiras ---------------------------------------

test('posições negativas ficam fora dos limites; não inteiras são inválidas', () => {
  const config = { width: 10, height: 10 };
  assert.equal(canPlaceObject(pos(-1, 0), fp(1, 1), config, []).reason, 'out_of_bounds');
  assert.equal(canPlaceObject(pos(0, -1), fp(1, 1), config, []).reason, 'out_of_bounds');
  assert.equal(canPlaceObject(pos(-5, -5), fp(2, 2), config, []).reason, 'out_of_bounds');
  assert.equal(isInsideGrid(pos(-1, 0), fp(1, 1), config), false);

  for (const bad of [pos(0.5, 0), pos(0, 1.5), pos(Number.NaN, 0), pos(0, Number.POSITIVE_INFINITY)]) {
    assert.equal(canPlaceObject(bad, fp(1, 1), config, []).reason, 'invalid_position');
  }
});

// 4. Objetos fora dos limites -------------------------------------------------

test('limites: encaixar exatamente na borda é válido, um passo além não', () => {
  const config = { width: 5, height: 4 };
  assert.equal(isInsideGrid(pos(0, 0), fp(5, 4), config), true);
  assert.equal(isInsideGrid(pos(4, 3), fp(1, 1), config), true);
  assert.equal(isInsideGrid(pos(1, 0), fp(5, 4), config), false);
  assert.equal(isInsideGrid(pos(0, 1), fp(5, 4), config), false);
  assert.equal(isInsideGrid(pos(5, 0), fp(1, 1), config), false);
  assert.equal(isInsideGrid(pos(0, 4), fp(1, 1), config), false);
  assert.equal(canPlaceObject(pos(3, 3), fp(3, 1), config, []).reason, 'out_of_bounds');
  assert.equal(canPlaceObject(pos(0, 0), fp(5, 4), config, []).valid, true);
});

// 5. Rotação ------------------------------------------------------------------

test('rotação 90/270 troca largura e altura; 0/180 mantêm; canto mínimo fixo', () => {
  assert.deepEqual(getRotatedFootprint(fp(3, 1), 0), fp(3, 1));
  assert.deepEqual(getRotatedFootprint(fp(3, 1), 90), fp(1, 3));
  assert.deepEqual(getRotatedFootprint(fp(3, 1), 180), fp(3, 1));
  assert.deepEqual(getRotatedFootprint(fp(3, 1), 270), fp(1, 3));
  assert.equal(getRotatedFootprint(fp(3, 1), 45), null);

  assert.deepEqual(getOccupiedCells(pos(2, 5, 0), fp(3, 2)), [
    { x: 2, y: 5 }, { x: 3, y: 5 }, { x: 4, y: 5 },
    { x: 2, y: 6 }, { x: 3, y: 6 }, { x: 4, y: 6 },
  ]);
  assert.deepEqual(getOccupiedCells(pos(2, 5, 90), fp(3, 2)), [
    { x: 2, y: 5 }, { x: 3, y: 5 },
    { x: 2, y: 6 }, { x: 3, y: 6 },
    { x: 2, y: 7 }, { x: 3, y: 7 },
  ]);
  assert.deepEqual(getOccupiedCells(pos(2, 5, 180), fp(3, 2)), getOccupiedCells(pos(2, 5, 0), fp(3, 2)));
  assert.deepEqual(getOccupiedCells(pos(2, 5, 270), fp(3, 2)), getOccupiedCells(pos(2, 5, 90), fp(3, 2)));
  assert.deepEqual(getFootprintRect(pos(2, 5, 90), fp(3, 2)), { x0: 2, y0: 5, x1: 4, y1: 8 });
});

test('a rotação decide se cabe nos limites e se colide', () => {
  const config = { width: 3, height: 2 };
  assert.equal(canPlaceObject(pos(0, 0, 0), fp(1, 3), config, []).reason, 'out_of_bounds');
  assert.equal(canPlaceObject(pos(0, 0, 90), fp(1, 3), config, []).valid, true);
  assert.equal(canPlaceObject(pos(0, 0, 45), fp(1, 1), config, []).reason, 'invalid_rotation');
  // `rotation` ausente não é aceito aqui; quem lê a API usa normalizeGridPosition (ausente → 0)
  assert.equal(canPlaceObject({ x: 0, y: 0 }, fp(1, 1), config, []).reason, 'invalid_rotation');

  const wide = { width: 10, height: 10 };
  const others = [occ('a', 4, 0, 1, 1)];
  assert.equal(canPlaceObject(pos(0, 0, 0), fp(5, 1), wide, others).reason, 'collision');
  assert.equal(canPlaceObject(pos(0, 0, 90), fp(5, 1), wide, others).valid, true);
});

test('normalizeGridPosition e normalizeFootprint seguem o contrato do backend', () => {
  assert.deepEqual(normalizeGridPosition({ x: 2, y: 3 }), pos(2, 3, 0));
  assert.deepEqual(normalizeGridPosition({ x: 2, y: 3, rotation: 270 }), pos(2, 3, 270));
  assert.deepEqual(normalizeGridPosition({ x: -1, y: 0 }), pos(-1, 0, 0));
  for (const bad of [null, [], {}, { x: 1 }, { x: 1.5, y: 2 }, { x: 1, y: 2, rotation: 45 }, { x: '1', y: 2 }]) {
    assert.equal(normalizeGridPosition(bad), null, JSON.stringify(bad));
  }
  assert.deepEqual(normalizeFootprint({ width: 2, height: 3, extra: true }), fp(2, 3));
  assert.equal(normalizeFootprint({ width: 0, height: 3 }), null);
  assert.equal(normalizeFootprint(undefined), null);
});

test('resolveIslandLayout trata ausência e invalidez explicitamente e ignora layout_json', () => {
  assert.deepEqual(resolveIslandLayout({ layout: { width: 12, height: 8 } }, '{"width":99,"height":99}'), {
    status: 'configured',
    layout: { width: 12, height: 8 },
  });
  assert.deepEqual(resolveIslandLayout({}, '{}'), { status: 'missing', hasIslandLayoutJson: false });
  assert.deepEqual(resolveIslandLayout(null, null), { status: 'missing', hasIslandLayoutJson: false });
  assert.deepEqual(resolveIslandLayout({}, '{"width":6,"height":6}'), { status: 'missing', hasIslandLayoutJson: true });
  assert.deepEqual(resolveIslandLayout({}, 'não é json'), { status: 'missing', hasIslandLayoutJson: false });
  assert.equal(resolveIslandLayout({ layout: { width: 0, height: 8 } }).status, 'invalid');
  assert.equal(resolveIslandLayout({ layout: 'grande' }).status, 'invalid');
});

// 6. Colisão ------------------------------------------------------------------

test('colisão: sobreposição é detectada; encostar nas bordas não é colisão', () => {
  const config = { width: 10, height: 10 };
  const placed = [occ('a', 2, 2, 3, 2), occ('b', 6, 6, 1, 1)];

  const overlap = canPlaceObject(pos(4, 3), fp(2, 2), config, placed);
  assert.equal(overlap.valid, false);
  assert.equal(overlap.reason, 'collision');
  assert.deepEqual(overlap.conflictingIds, ['a']);

  assert.equal(canPlaceObject(pos(5, 2), fp(2, 2), config, placed).valid, true);
  assert.equal(canPlaceObject(pos(2, 4), fp(3, 1), config, placed).valid, true);
  assert.equal(canPlaceObject(pos(0, 2), fp(2, 2), config, placed).valid, true);
  assert.equal(canPlaceObject(pos(2, 0), fp(3, 2), config, placed).valid, true);
  assert.equal(canPlaceObject(pos(2, 2), fp(1, 1), config, placed).reason, 'collision');

  const both = canPlaceObject(pos(2, 2), fp(5, 5), config, placed);
  assert.deepEqual(both.conflictingIds, ['a', 'b']);
});

test('excludedId ignora o próprio objeto (mover/rotacionar) e só ele', () => {
  const config = { width: 10, height: 10 };
  const placed = [occ('a', 2, 2, 2, 2), occ('b', 4, 2, 2, 2)];
  assert.equal(canPlaceObject(pos(2, 2), fp(2, 2), config, placed).reason, 'collision');
  assert.equal(canPlaceObject(pos(2, 2, 90), fp(2, 2), config, placed, 'a').valid, true);
  assert.equal(canPlaceObject(pos(3, 2), fp(2, 2), config, placed, 'a').reason, 'collision');
});

test('ocupante corrompido bloqueia a validação (falha fechada)', () => {
  const config = { width: 10, height: 10 };
  const broken = { id: 'x', kind: 'building', position: pos(1.5, 0), footprint: fp(1, 1) };
  const result = canPlaceObject(pos(8, 8), fp(1, 1), config, [broken]);
  assert.equal(result.reason, 'invalid_occupant');
  assert.equal(canPlaceObject(pos(8, 8), fp(1, 1), config, [broken], 'x').valid, true);
});

test('placeObject valida antes de inserir, não permite sobreposição nem id duplicado e não muta', () => {
  const config = { width: 6, height: 6 };
  const start = deepFreeze([occ('a', 0, 0, 2, 2)]);

  const ok = placeObject(pos(3, 3), fp(2, 1), config, start, { id: 'b', kind: 'habitat' });
  assert.equal(ok.placed, true);
  assert.equal(ok.validation.valid, true);
  assert.equal(ok.occupants.length, 2);
  assert.notEqual(ok.occupants, start);
  assert.equal(ok.occupants[0], start[0]);
  assert.deepEqual(ok.occupants[1], { id: 'b', kind: 'habitat', position: pos(3, 3), footprint: fp(2, 1) });
  assert.equal(start.length, 1);

  const overlap = placeObject(pos(1, 1), fp(2, 2), config, start, { id: 'c', kind: 'building' });
  assert.equal(overlap.placed, false);
  assert.equal(overlap.validation.reason, 'collision');
  assert.equal(overlap.occupants, start);

  assert.equal(placeObject(pos(4, 4), fp(1, 1), config, start, { id: 'a', kind: 'building' }).validation.reason, 'duplicate_id');
  assert.equal(placeObject(pos(5, 5), fp(2, 2), config, start, { id: 'd', kind: 'building' }).validation.reason, 'out_of_bounds');
  assert.equal(placeObject(pos(4, 4), fp(1, 1), config, start, { id: '', kind: 'building' }).validation.reason, 'invalid_object');
  assert.equal(placeObject(pos(4, 4), fp(1, 1), config, start, null).validation.reason, 'invalid_object');

  // cópia defensiva: mudar o argumento depois não corrompe a coleção
  const mutablePosition = pos(4, 4);
  const placed = placeObject(mutablePosition, fp(1, 1), config, start, { id: 'e', kind: 'building' });
  mutablePosition.x = 0;
  assert.equal(placed.occupants[1].position.x, 4);
});

// 7. Remoção ------------------------------------------------------------------

test('removeObject remove somente o objeto pedido e preserva os demais por referência', () => {
  const a = occ('a', 0, 0, 1, 1);
  const b = occ('b', 2, 0, 1, 1);
  const c = occ('c', 4, 0, 1, 1);
  const list = deepFreeze([a, b, c]);

  const without = removeObject('b', list);
  assert.deepEqual(without.map((o) => o.id), ['a', 'c']);
  assert.equal(without[0], a);
  assert.equal(without[1], c);
  assert.equal(list.length, 3);

  const unchanged = removeObject('zzz', list);
  assert.deepEqual(unchanged.map((o) => o.id), ['a', 'b', 'c']);
  assert.notEqual(unchanged, list);
  assert.deepEqual(removeObject('a', []), []);

  // a área liberada volta a aceitar construção
  const config = { width: 6, height: 2 };
  assert.equal(canPlaceObject(pos(2, 0), fp(1, 1), config, list).reason, 'collision');
  assert.equal(canPlaceObject(pos(2, 0), fp(1, 1), config, without).valid, true);
});
