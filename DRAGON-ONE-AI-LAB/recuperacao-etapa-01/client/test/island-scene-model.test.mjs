import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildRenderables,
  createSceneModelFromWorld,
  deriveDragonSlots,
  SCENE_LAYER_GROUND,
  SCENE_LAYER_STANDING,
} from '../src/components/game/island/island-scene-model.ts';
import { gridToScreen } from '../src/components/game/island/island-projection.ts';

const PROJECTION = { tileWidth: 128, tileHeight: 64, originX: 500, originY: 100 };
const LAYOUT = { width: 10, height: 10 };

// Stub SOMENTE de teste: o produto não possui sprites; o registro real é injetado.
const STUB_SPRITE = { source: 1, width: 200, height: 300, anchorX: 100, anchorY: 280 };
const withSprites = () => STUB_SPRITE;
const withoutSprites = () => null;

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

const building = (sourceId, x, y, width, height, rotation = 0) => ({
  kind: 'building',
  id: `building:${sourceId}`,
  sourceId,
  spriteKey: `b${sourceId}`,
  position: { x, y, rotation },
  footprint: { width, height },
  level: 1,
  state: 'completed',
});

const habitat = (sourceId, x, y, width, height) => ({
  kind: 'habitat',
  id: `habitat:${sourceId}`,
  sourceId,
  spriteKey: `h${sourceId}`,
  position: { x, y, rotation: 0 },
  footprint: { width, height },
  buildingId: sourceId + 100,
  element: 'fire',
  capacity: 4,
  dragonsCount: 0,
  level: 1,
  state: 'completed',
});

const dragon = (sourceId, x, y) => ({
  kind: 'dragon',
  id: `dragon:${sourceId}`,
  sourceId,
  spriteKey: String(sourceId),
  position: { x, y },
  habitatId: 1,
  element: 'fire',
  level: 1,
});

// Renderáveis -----------------------------------------------------------------

test('buildRenderables projeta com gridToScreen, ordena por profundidade e não toca na posição lógica', () => {
  const objects = deepFreeze([building(1, 6, 6, 2, 2), habitat(2, 0, 0, 3, 3), dragon(3, 1, 1), building(4, 2, 5, 1, 1)]);
  const snapshot = JSON.stringify(objects);

  const { renderables, diagnostics } = buildRenderables({
    layout: LAYOUT,
    projection: PROJECTION,
    objects,
    resolveSprite: withSprites,
  });

  assert.equal(JSON.stringify(objects), snapshot);
  assert.deepEqual(diagnostics, []);
  // chão primeiro (habitat), depois objetos em pé do fundo para a frente
  assert.deepEqual(renderables.map((r) => r.id), ['habitat:2', 'dragon:3', 'building:4', 'building:1']);
  assert.equal(renderables[0].layer, SCENE_LAYER_GROUND);
  assert.equal(renderables[1].layer, SCENE_LAYER_STANDING);

  const b1 = renderables.find((r) => r.id === 'building:1');
  assert.deepEqual(b1.groundPoint, gridToScreen({ x: 7, y: 7 }, PROJECTION));
  assert.deepEqual(b1.spriteRect, {
    x: b1.groundPoint.x - 100,
    y: b1.groundPoint.y - 280,
    width: 200,
    height: 300,
  });
  assert.equal(b1.object, objects[0]);
  assert.equal(b1.object.position, objects[0].position);
});

test('dragão fracionário usa o centro do próprio 1×1; a rotação do edifício muda o ponto de apoio', () => {
  const { renderables } = buildRenderables({
    layout: LAYOUT,
    projection: PROJECTION,
    objects: [dragon(1, 2, 3), building(2, 1, 1, 3, 1, 90)],
    resolveSprite: withoutSprites,
  });
  assert.deepEqual(renderables.find((r) => r.id === 'dragon:1').groundPoint, gridToScreen({ x: 2.5, y: 3.5 }, PROJECTION));
  assert.deepEqual(renderables.find((r) => r.id === 'building:2').groundPoint, gridToScreen({ x: 1.5, y: 2.5 }, PROJECTION));
});

test('o retângulo do sprite está em espaço de mundo: não depende de zoom nem de câmera', () => {
  const run = () =>
    buildRenderables({ layout: LAYOUT, projection: PROJECTION, objects: [building(1, 3, 4, 2, 2)], resolveSprite: withSprites })
      .renderables[0];
  // buildRenderables não recebe câmera: o resultado é uma função só de grade + projeção + sprite
  assert.deepEqual(run().spriteRect, run().spriteRect);
  assert.deepEqual(run().groundPoint, gridToScreen({ x: 4, y: 5 }, PROJECTION));
});

test('escala do sprite multiplica tamanho e âncora', () => {
  const scaled = () => ({ ...STUB_SPRITE, scale: 0.5 });
  const [r] = buildRenderables({ layout: LAYOUT, projection: PROJECTION, objects: [building(1, 0, 0, 1, 1)], resolveSprite: scaled }).renderables;
  assert.equal(r.spriteRect.width, 100);
  assert.equal(r.spriteRect.height, 150);
  assert.equal(r.spriteRect.x, r.groundPoint.x - 50);
  assert.equal(r.spriteRect.y, r.groundPoint.y - 140);
});

test('diagnósticos: sprite ausente/inválido, geometria inválida, fora dos limites e id duplicado', () => {
  const invalidSprite = (object) => (object.id === 'building:2' ? { ...STUB_SPRITE, width: 0 } : STUB_SPRITE);
  const objects = [
    building(1, 0, 0, 1, 1),
    building(2, 2, 2, 1, 1),
    building(3, 4.5, 4, 1, 1),
    building(4, 9, 9, 3, 3),
    building(1, 5, 5, 1, 1),
    { ...dragon(9, Number.NaN, 0) },
    building(6, 1, 1, 1, 1, 45),
  ];
  const { renderables, diagnostics } = buildRenderables({
    layout: LAYOUT,
    projection: PROJECTION,
    objects,
    resolveSprite: invalidSprite,
  });
  const codeOf = (id) => diagnostics.filter((d) => d.objectId === id).map((d) => d.code);

  assert.deepEqual(codeOf('building:2'), ['invalid_sprite']);
  assert.deepEqual(codeOf('building:3'), ['invalid_geometry']);
  assert.deepEqual(codeOf('building:4'), ['out_of_bounds']);
  assert.deepEqual(codeOf('dragon:9'), ['invalid_geometry']);
  assert.deepEqual(codeOf('building:6'), ['invalid_geometry']);
  assert.ok(codeOf('building:1').includes('duplicate_id'));

  const ids = renderables.map((r) => r.id);
  assert.ok(ids.includes('building:4'), 'fora dos limites é desenhado e sinalizado');
  assert.ok(!ids.includes('building:3') && !ids.includes('dragon:9') && !ids.includes('building:6'));
  assert.equal(ids.filter((id) => id === 'building:1').length, 1);
  assert.equal(renderables.find((r) => r.id === 'building:2').sprite, null);

  const none = buildRenderables({ layout: LAYOUT, projection: PROJECTION, objects: [building(1, 0, 0, 1, 1)], resolveSprite: withoutSprites });
  assert.deepEqual(none.diagnostics.map((d) => d.code), ['missing_sprite']);
  assert.equal(none.renderables[0].sprite, null);
  assert.equal(none.renderables[0].spriteRect, null);
});

// Backend → cena --------------------------------------------------------------

const baseWorld = (overrides = {}) => ({
  world: {
    id: 1, world_key: 'normal', name: 'Mundo Normal', availability: 'active', player_state: 'active',
    config: { layout: { width: 12, height: 10 } }, progress: null,
  },
  island: { id: 7, name: 'Ilha', level: 1, layout_json: '{}', created_at: '2026-12-25 10:00:00' },
  habitats: [],
  buildings: [],
  availableBuildings: [],
  ...overrides,
});

const worldBuilding = (id, key, category, position, footprint, state = 'completed') => ({
  id, level: 2, state, position, stateData: {}, building_key: key, category,
  config: footprint ? { footprint } : {},
});

const ownedDragon = (ownershipId, dragonId, habitatId) => ({
  ownership_id: ownershipId, dragon_id: dragonId, name: 'x', primary_element: 'fire', elements: ['fire'],
  rarity: 'common', description: null, base_power: 1, level: 3, experience: 0, obtained_at: '2026-12-25 10:00:00',
  world_habitat_id: habitatId,
});

test('sem world.config.layout o modelo vem vazio e o motivo é explícito', () => {
  const missing = createSceneModelFromWorld(
    baseWorld({
      world: { ...baseWorld().world, config: {} },
      island: { ...baseWorld().island, layout_json: '{"width":8,"height":8}' },
      buildings: [worldBuilding(1, 'farm', 'farm', {}, { width: 2, height: 2 })],
    }),
    [],
  );
  assert.deepEqual(missing.layout, { status: 'missing', hasIslandLayoutJson: true });
  assert.deepEqual([missing.buildings, missing.habitats, missing.dragons, missing.diagnostics], [[], [], [], []]);

  const invalid = createSceneModelFromWorld(baseWorld({ world: { ...baseWorld().world, config: { layout: { width: 0, height: 3 } } } }), []);
  assert.equal(invalid.layout.status, 'invalid');

  const noIsland = createSceneModelFromWorld(baseWorld({ island: null }), []);
  assert.equal(noIsland.layout.status, 'configured');
  assert.deepEqual(noIsland.buildings, []);
});

test('createSceneModelFromWorld usa as posições do backend sem duplicar nem inventar', () => {
  const world = deepFreeze(
    baseWorld({
      buildings: [
        worldBuilding(11, 'farm_a', 'farm', { x: 1, y: 1 }, { width: 2, height: 2 }),
        worldBuilding(12, 'fire_habitat', 'habitat', { x: 5, y: 2, rotation: 90 }, { width: 3, height: 2 }),
        worldBuilding(13, 'half_built', 'farm', {}, { width: 1, height: 1 }, 'constructing'),
        worldBuilding(14, 'no_area', 'farm', { x: 8, y: 8 }, undefined),
        worldBuilding(15, 'new_habitat', 'habitat', { x: 0, y: 8 }, { width: 2, height: 1 }, 'constructing'),
      ],
      habitats: [
        { id: 3, name: 'Habitat de Fogo', element: 'fire', capacity: 4, dragons_count: 2, building_id: 12, building_key: 'fire_habitat' },
        { id: 4, name: 'Órfão', element: 'water', capacity: 1, dragons_count: 0, building_id: null, building_key: null },
      ],
    }),
  );
  const dragons = deepFreeze([ownedDragon(40, 900, 3), ownedDragon(41, 901, 3), ownedDragon(42, 902, null)]);
  const snapshot = JSON.stringify([world, dragons]);

  const model = createSceneModelFromWorld(world, dragons);
  assert.equal(JSON.stringify([world, dragons]), snapshot);

  assert.deepEqual(model.layout, { status: 'configured', layout: { width: 12, height: 10 } });
  assert.deepEqual(model.buildings.map((b) => b.id), ['building:11', 'building:15']);
  assert.deepEqual(model.buildings[0].position, { x: 1, y: 1, rotation: 0 });
  assert.equal(model.buildings[0].spriteKey, 'farm_a');

  assert.equal(model.habitats.length, 1);
  const [h] = model.habitats;
  assert.equal(h.id, 'habitat:3');
  assert.equal(h.sourceId, 3);
  assert.equal(h.buildingId, 12);
  assert.deepEqual(h.position, { x: 5, y: 2, rotation: 90 });
  assert.deepEqual(h.footprint, { width: 3, height: 2 });
  assert.equal(h.dragonsCount, 2);
  assert.ok(!model.buildings.some((b) => b.sourceId === 12), 'o edifício do habitat não é desenhado duas vezes');

  const diagnostics = Object.fromEntries(model.diagnostics.map((d) => [d.objectId, d.code]));
  assert.deepEqual(diagnostics, {
    'building:13': 'missing_position',
    'building:14': 'invalid_geometry',
    'habitat:4': 'habitat_without_building',
  });

  // dragões: somente os atribuídos a um habitat posicionado, dentro da área rotacionada (2×3)
  assert.deepEqual(model.dragons.map((d) => d.id), ['dragon:40', 'dragon:41']);
  assert.deepEqual(model.dragons.map((d) => d.position), [{ x: 5, y: 2 }, { x: 6, y: 2 }]);
  assert.equal(model.dragons[0].spriteKey, '900');
  assert.equal(model.dragons[0].habitatId, 3);
});

test('o modelo de cena passa por buildRenderables sem diagnósticos de geometria', () => {
  const world = baseWorld({
    buildings: [
      worldBuilding(11, 'farm_a', 'farm', { x: 1, y: 1 }, { width: 2, height: 2 }),
      worldBuilding(12, 'fire_habitat', 'habitat', { x: 5, y: 2 }, { width: 3, height: 2 }),
    ],
    habitats: [{ id: 3, name: 'H', element: 'fire', capacity: 4, dragons_count: 1, building_id: 12, building_key: 'fire_habitat' }],
  });
  const model = createSceneModelFromWorld(world, [ownedDragon(40, 900, 3)]);
  const result = buildRenderables({
    layout: model.layout.layout,
    projection: PROJECTION,
    objects: [...model.buildings, ...model.habitats, ...model.dragons],
    resolveSprite: withoutSprites,
  });
  assert.deepEqual(result.diagnostics.map((d) => d.code), ['missing_sprite', 'missing_sprite', 'missing_sprite']);
  assert.deepEqual(result.renderables.map((r) => r.id), ['habitat:3', 'building:11', 'dragon:40']);
});

test('deriveDragonSlots é determinístico, em rodízio quando faltam células, e ignora quem não tem habitat', () => {
  const small = habitat(1, 4, 4, 2, 1);
  const owned = [
    { ...ownedDragon(30, 1, 1) },
    { ...ownedDragon(10, 2, 1) },
    { ...ownedDragon(20, 3, 1) },
    { ...ownedDragon(5, 4, null) },
    { ...ownedDragon(6, 5, 99) },
  ];
  const slots = deriveDragonSlots([small], owned);
  assert.deepEqual(slots.map((d) => [d.sourceId, d.position.x, d.position.y]), [[10, 4, 4], [20, 5, 4], [30, 4, 4]]);
  assert.deepEqual(deriveDragonSlots([small], [...owned].reverse()).map((d) => d.id), slots.map((d) => d.id));
});
