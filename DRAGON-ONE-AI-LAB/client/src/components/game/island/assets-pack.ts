/**
 * Pacote de sprites, palco fixo e tabela da máscara.
 *
 * @dragon-one:mask-system
 * Gerado por tools/setup-mask-system.mjs — não editar o cabeçalho.
 */

import type { SpritePackEntry, SpriteRegistry } from './sprite-registry';
import { createSpriteDescriptor } from './sprite-registry';
import type { StagePlacement } from './sprite-registry';
import { buildMaskIndex, type MaskCell } from './island-stage';

export const ASGARD_SPRITE_ID = 701;
export const ASGARD_LAYER_700_ID = 700;
export const ASGARD_LAYER_702_ID = 702;
export const ASGARD_LAYER_703_ID = 703;
export const METEOR_SPRITE_ID = 262;
export const ATLAS_SPRITE_ID = 548;
export const BREEDING_NEST_SPRITE_ID = 500160;

/** Palco fixo do SWF: imagem principal 811x633. */
export const ASGARD_STAGE = Object.freeze({ width: 811, height: 633 });

export const INITIAL_ASSET_KEYS = Object.freeze({
    island: 'island.asgard',
    islandLayer700: 'island.asgard.layer700',
    islandLayer702: 'island.asgard.layer702',
    islandLayer703: 'island.asgard.layer703',
    meteor: 'dragon.meteor',
    atlas: 'dragon.atlas',
    breedingNest: 'building.breeding_nest'
});

/** Imagem principal: dita o quadro de toda a pilha. */
export const ASGARD_BASE_KEY = INITIAL_ASSET_KEYS.island;

const ASGARD_FRAME_COUNT = 100;
const ASGARD_LAYER_700_FRAME_COUNT = 99;
const ASGARD_LAYER_702_FRAME_COUNT = 1;
const ASGARD_LAYER_703_FRAME_COUNT = 2;
const METEOR_FRAME_COUNT = 199;
const ATLAS_FRAME_COUNT = 94;
const BREEDING_NEST_FRAME_COUNT = 2;

export const DRAGON_IDLE_FRAME_LIMIT = 30;

const DRAGON_FRAME_DURATION_MS = 140;
const ASGARD_FRAME_DURATION_MS = 80;
const BREEDING_NEST_FRAME_DURATION_MS = 600;

export function temporaryFrameId(spriteId: number, frameIndex: number): number {
    if (!Number.isSafeInteger(spriteId) || spriteId <= 0) throw new Error('DefineSprite inválido: ' + spriteId);
    if (!Number.isSafeInteger(frameIndex) || frameIndex < 0) throw new Error('Índice de quadro inválido: ' + frameIndex);

    return spriteId * 1000 + frameIndex;
}

function framesFor(spriteId: number, count: number): readonly number[] {
    const frames: number[] = [];

    for (let index = 0; index < count; index += 1) frames.push(temporaryFrameId(spriteId, index));

    return Object.freeze(frames);
}

function idleFramesFor(spriteId: number, count: number, limit: number): readonly number[] {
    return framesFor(spriteId, Math.min(count, limit));
}

interface AsgardLayerRow {
    readonly key: string;
    readonly spriteId: number;
    readonly role: 'floor' | 'mask';
    readonly layer: number;
    readonly frameCount: number;
    readonly placement: StagePlacement;
}

/**
 * BLOCO DE PAREAMENTO. 'layer' é a profundidade do SWF; 'placement' é a translação.
 * A camada 6 (DefineSprite_703) NÃO é chão: é a MÁSCARA DE ÁREAS BLOQUEADAS,
 * dividida em quadrados alinhados à grade e controlada por visibilidade.
 */
const ASGARD_LAYER_TABLE: readonly AsgardLayerRow[] = Object.freeze([
    { key: INITIAL_ASSET_KEYS.islandLayer700, spriteId: ASGARD_LAYER_700_ID, role: 'floor', layer: 1, frameCount: ASGARD_LAYER_700_FRAME_COUNT, placement: { x: 0, y: 0 } },
    { key: INITIAL_ASSET_KEYS.island, spriteId: ASGARD_SPRITE_ID, role: 'floor', layer: 2, frameCount: ASGARD_FRAME_COUNT, placement: { x: 0, y: 0 } },
    { key: INITIAL_ASSET_KEYS.islandLayer702, spriteId: ASGARD_LAYER_702_ID, role: 'floor', layer: 4, frameCount: ASGARD_LAYER_702_FRAME_COUNT, placement: { x: 0, y: 0 } },
    { key: INITIAL_ASSET_KEYS.islandLayer703, spriteId: ASGARD_LAYER_703_ID, role: 'mask', layer: 6, frameCount: ASGARD_LAYER_703_FRAME_COUNT, placement: { x: 0, y: 0 } }
]);

const ISLAND_BAND_BASE = -1000;

function islandOffsetForLayer(layer: number): number {
    return ISLAND_BAND_BASE + (layer - 1) * 0.1;
}

const SORT_OFFSET = Object.freeze({ habitat: 0, breedingNest: 0.1, dragonBase: 0.5 });

/** Somente chão: a máscara fica fora desta lista. */
export const ISLAND_LAYERS: readonly { readonly key: string; readonly sortOffset: number }[] = Object.freeze(
    [...ASGARD_LAYER_TABLE]
        .filter(row => row.role === 'floor')
        .sort((a, b) => a.layer - b.layer)
        .map(row => ({ key: row.key, sortOffset: islandOffsetForLayer(row.layer) }))
);

/** Camada 6: máscara de áreas bloqueadas. */
export const ASGARD_MASK_KEY = INITIAL_ASSET_KEYS.islandLayer703;

/**
 * BLOCO DE QUADRADOS DA MÁSCARA — coordenadas exatas do SWF.
 * Vazio = o cliente cai na divisão linear. Preencher com tools/extract_mask_squares.mjs.
 */
export const MASK_CELLS: readonly MaskCell[] = Object.freeze([]);

export const MASK_CELL_INDEX = buildMaskIndex(MASK_CELLS);

function islandPackEntry(row: AsgardLayerRow): SpritePackEntry {
    return {
        key: row.key,
        kind: 'island',
        role: row.role,
        layer: row.layer,
        placement: row.placement,
        frames: framesFor(row.spriteId, row.frameCount),
        frameDurationMs: ASGARD_FRAME_DURATION_MS,
        anchor: { x: 0.5, y: 0.5 },
        footprintTiles: { width: ASGARD_STAGE.width, height: ASGARD_STAGE.height },
        sortOffset: islandOffsetForLayer(row.layer)
    };
}

export const INITIAL_ASSET_PACK: readonly SpritePackEntry[] = Object.freeze([
    ...ASGARD_LAYER_TABLE.map(islandPackEntry),
    {
        key: INITIAL_ASSET_KEYS.meteor,
        kind: 'dragon',
        frames: idleFramesFor(METEOR_SPRITE_ID, METEOR_FRAME_COUNT, DRAGON_IDLE_FRAME_LIMIT),
        frameDurationMs: DRAGON_FRAME_DURATION_MS,
        anchor: { x: 0.5, y: 0.9 },
        footprintTiles: { width: 1, height: 1 },
        sortOffset: SORT_OFFSET.dragonBase
    },
    {
        key: INITIAL_ASSET_KEYS.atlas,
        kind: 'dragon',
        frames: idleFramesFor(ATLAS_SPRITE_ID, ATLAS_FRAME_COUNT, DRAGON_IDLE_FRAME_LIMIT),
        frameDurationMs: DRAGON_FRAME_DURATION_MS,
        anchor: { x: 0.5, y: 0.9 },
        footprintTiles: { width: 1, height: 1 },
        sortOffset: SORT_OFFSET.dragonBase + 0.05
    },
    {
        key: INITIAL_ASSET_KEYS.breedingNest,
        kind: 'building',
        frames: framesFor(BREEDING_NEST_SPRITE_ID, BREEDING_NEST_FRAME_COUNT),
        frameDurationMs: BREEDING_NEST_FRAME_DURATION_MS,
        anchor: { x: 0.5, y: 1 },
        footprintTiles: { width: 2, height: 2 },
        sortOffset: SORT_OFFSET.breedingNest
    }
]);

export function registerInitialAssets(registry: SpriteRegistry): number {
    for (const entry of INITIAL_ASSET_PACK) registry.register(entry);

    return INITIAL_ASSET_PACK.length;
}

export function bindFrames(registry: SpriteRegistry, modules: Readonly<Record<number, number>>): number {
    let bound = 0;

    for (const key of Object.values(INITIAL_ASSET_KEYS)) {
        const descriptor = registry.get(key);
        if (!descriptor) continue;

        const frames = descriptor.frames.map(frame => {
            if (frame === null) return null;

            const module = modules[frame];
            if (module === undefined) return frame;

            bound += 1;
            return module;
        });

        registry.register({ ...descriptor, frames });
    }

    return bound;
}

export const FRAME_MODULES: Readonly<Record<number, number>> = Object.freeze({
    // DefineSprite_700 (99 quadros)
    700000: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/1.png'),
    700001: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/2.png'),
    700002: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/3.png'),
    700003: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/4.png'),
    700004: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/5.png'),
    700005: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/6.png'),
    700006: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/7.png'),
    700007: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/8.png'),
    700008: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/9.png'),
    700009: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/10.png'),
    700010: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/11.png'),
    700011: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/12.png'),
    700012: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/13.png'),
    700013: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/14.png'),
    700014: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/15.png'),
    700015: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/16.png'),
    700016: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/17.png'),
    700017: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/18.png'),
    700018: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/19.png'),
    700019: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/20.png'),
    700020: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/21.png'),
    700021: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/22.png'),
    700022: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/23.png'),
    700023: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/24.png'),
    700024: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/25.png'),
    700025: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/26.png'),
    700026: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/27.png'),
    700027: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/28.png'),
    700028: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/29.png'),
    700029: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/30.png'),
    700030: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/31.png'),
    700031: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/32.png'),
    700032: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/33.png'),
    700033: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/34.png'),
    700034: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/35.png'),
    700035: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/36.png'),
    700036: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/37.png'),
    700037: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/38.png'),
    700038: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/39.png'),
    700039: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/40.png'),
    700040: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/41.png'),
    700041: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/42.png'),
    700042: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/43.png'),
    700043: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/44.png'),
    700044: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/45.png'),
    700045: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/46.png'),
    700046: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/47.png'),
    700047: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/48.png'),
    700048: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/49.png'),
    700049: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/50.png'),
    700050: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/51.png'),
    700051: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/52.png'),
    700052: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/53.png'),
    700053: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/54.png'),
    700054: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/55.png'),
    700055: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/56.png'),
    700056: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/57.png'),
    700057: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/58.png'),
    700058: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/59.png'),
    700059: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/60.png'),
    700060: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/61.png'),
    700061: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/62.png'),
    700062: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/63.png'),
    700063: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/64.png'),
    700064: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/65.png'),
    700065: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/66.png'),
    700066: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/67.png'),
    700067: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/68.png'),
    700068: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/69.png'),
    700069: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/70.png'),
    700070: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/71.png'),
    700071: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/72.png'),
    700072: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/73.png'),
    700073: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/74.png'),
    700074: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/75.png'),
    700075: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/76.png'),
    700076: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/77.png'),
    700077: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/78.png'),
    700078: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/79.png'),
    700079: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/80.png'),
    700080: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/81.png'),
    700081: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/82.png'),
    700082: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/83.png'),
    700083: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/84.png'),
    700084: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/85.png'),
    700085: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/86.png'),
    700086: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/87.png'),
    700087: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/88.png'),
    700088: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/89.png'),
    700089: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/90.png'),
    700090: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/91.png'),
    700091: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/92.png'),
    700092: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/93.png'),
    700093: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/94.png'),
    700094: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/95.png'),
    700095: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/96.png'),
    700096: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/97.png'),
    700097: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/98.png'),
    700098: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_700/99.png'),

    // DefineSprite_701 (100 quadros)
    701000: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/1.png'),
    701001: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/2.png'),
    701002: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/3.png'),
    701003: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/4.png'),
    701004: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/5.png'),
    701005: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/6.png'),
    701006: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/7.png'),
    701007: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/8.png'),
    701008: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/9.png'),
    701009: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/10.png'),
    701010: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/11.png'),
    701011: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/12.png'),
    701012: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/13.png'),
    701013: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/14.png'),
    701014: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/15.png'),
    701015: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/16.png'),
    701016: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/17.png'),
    701017: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/18.png'),
    701018: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/19.png'),
    701019: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/20.png'),
    701020: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/21.png'),
    701021: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/22.png'),
    701022: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/23.png'),
    701023: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/24.png'),
    701024: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/25.png'),
    701025: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/26.png'),
    701026: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/27.png'),
    701027: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/28.png'),
    701028: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/29.png'),
    701029: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/30.png'),
    701030: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/31.png'),
    701031: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/32.png'),
    701032: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/33.png'),
    701033: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/34.png'),
    701034: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/35.png'),
    701035: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/36.png'),
    701036: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/37.png'),
    701037: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/38.png'),
    701038: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/39.png'),
    701039: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/40.png'),
    701040: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/41.png'),
    701041: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/42.png'),
    701042: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/43.png'),
    701043: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/44.png'),
    701044: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/45.png'),
    701045: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/46.png'),
    701046: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/47.png'),
    701047: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/48.png'),
    701048: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/49.png'),
    701049: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/50.png'),
    701050: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/51.png'),
    701051: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/52.png'),
    701052: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/53.png'),
    701053: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/54.png'),
    701054: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/55.png'),
    701055: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/56.png'),
    701056: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/57.png'),
    701057: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/58.png'),
    701058: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/59.png'),
    701059: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/60.png'),
    701060: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/61.png'),
    701061: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/62.png'),
    701062: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/63.png'),
    701063: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/64.png'),
    701064: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/65.png'),
    701065: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/66.png'),
    701066: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/67.png'),
    701067: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/68.png'),
    701068: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/69.png'),
    701069: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/70.png'),
    701070: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/71.png'),
    701071: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/72.png'),
    701072: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/73.png'),
    701073: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/74.png'),
    701074: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/75.png'),
    701075: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/76.png'),
    701076: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/77.png'),
    701077: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/78.png'),
    701078: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/79.png'),
    701079: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/80.png'),
    701080: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/81.png'),
    701081: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/82.png'),
    701082: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/83.png'),
    701083: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/84.png'),
    701084: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/85.png'),
    701085: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/86.png'),
    701086: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/87.png'),
    701087: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/88.png'),
    701088: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/89.png'),
    701089: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/90.png'),
    701090: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/91.png'),
    701091: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/92.png'),
    701092: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/93.png'),
    701093: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/94.png'),
    701094: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/95.png'),
    701095: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/96.png'),
    701096: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/97.png'),
    701097: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/98.png'),
    701098: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/99.png'),
    701099: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_701/100.png'),

    // DefineSprite_702 (1 quadros)
    702000: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_702/1.png'),

    // DefineSprite_703 (2 quadros)
    703000: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_703_0158_asgard_island_b/1.png'),
    703001: require('../../../../assets/extracted/islands/asgard/sprites/DefineSprite_703_0158_asgard_island_b/2.png'),

    // DefineSprite_262 (199 quadros)
    262000: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/1.png'),
    262001: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/2.png'),
    262002: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/3.png'),
    262003: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/4.png'),
    262004: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/5.png'),
    262005: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/6.png'),
    262006: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/7.png'),
    262007: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/8.png'),
    262008: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/9.png'),
    262009: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/10.png'),
    262010: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/11.png'),
    262011: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/12.png'),
    262012: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/13.png'),
    262013: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/14.png'),
    262014: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/15.png'),
    262015: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/16.png'),
    262016: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/17.png'),
    262017: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/18.png'),
    262018: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/19.png'),
    262019: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/20.png'),
    262020: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/21.png'),
    262021: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/22.png'),
    262022: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/23.png'),
    262023: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/24.png'),
    262024: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/25.png'),
    262025: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/26.png'),
    262026: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/27.png'),
    262027: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/28.png'),
    262028: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/29.png'),
    262029: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/30.png'),
    262030: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/31.png'),
    262031: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/32.png'),
    262032: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/33.png'),
    262033: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/34.png'),
    262034: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/35.png'),
    262035: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/36.png'),
    262036: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/37.png'),
    262037: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/38.png'),
    262038: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/39.png'),
    262039: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/40.png'),
    262040: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/41.png'),
    262041: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/42.png'),
    262042: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/43.png'),
    262043: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/44.png'),
    262044: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/45.png'),
    262045: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/46.png'),
    262046: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/47.png'),
    262047: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/48.png'),
    262048: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/49.png'),
    262049: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/50.png'),
    262050: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/51.png'),
    262051: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/52.png'),
    262052: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/53.png'),
    262053: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/54.png'),
    262054: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/55.png'),
    262055: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/56.png'),
    262056: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/57.png'),
    262057: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/58.png'),
    262058: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/59.png'),
    262059: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/60.png'),
    262060: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/61.png'),
    262061: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/62.png'),
    262062: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/63.png'),
    262063: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/64.png'),
    262064: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/65.png'),
    262065: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/66.png'),
    262066: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/67.png'),
    262067: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/68.png'),
    262068: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/69.png'),
    262069: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/70.png'),
    262070: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/71.png'),
    262071: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/72.png'),
    262072: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/73.png'),
    262073: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/74.png'),
    262074: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/75.png'),
    262075: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/76.png'),
    262076: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/77.png'),
    262077: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/78.png'),
    262078: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/79.png'),
    262079: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/80.png'),
    262080: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/81.png'),
    262081: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/82.png'),
    262082: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/83.png'),
    262083: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/84.png'),
    262084: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/85.png'),
    262085: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/86.png'),
    262086: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/87.png'),
    262087: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/88.png'),
    262088: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/89.png'),
    262089: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/90.png'),
    262090: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/91.png'),
    262091: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/92.png'),
    262092: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/93.png'),
    262093: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/94.png'),
    262094: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/95.png'),
    262095: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/96.png'),
    262096: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/97.png'),
    262097: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/98.png'),
    262098: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/99.png'),
    262099: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/100.png'),
    262100: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/101.png'),
    262101: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/102.png'),
    262102: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/103.png'),
    262103: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/104.png'),
    262104: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/105.png'),
    262105: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/106.png'),
    262106: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/107.png'),
    262107: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/108.png'),
    262108: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/109.png'),
    262109: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/110.png'),
    262110: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/111.png'),
    262111: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/112.png'),
    262112: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/113.png'),
    262113: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/114.png'),
    262114: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/115.png'),
    262115: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/116.png'),
    262116: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/117.png'),
    262117: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/118.png'),
    262118: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/119.png'),
    262119: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/120.png'),
    262120: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/121.png'),
    262121: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/122.png'),
    262122: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/123.png'),
    262123: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/124.png'),
    262124: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/125.png'),
    262125: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/126.png'),
    262126: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/127.png'),
    262127: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/128.png'),
    262128: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/129.png'),
    262129: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/130.png'),
    262130: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/131.png'),
    262131: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/132.png'),
    262132: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/133.png'),
    262133: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/134.png'),
    262134: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/135.png'),
    262135: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/136.png'),
    262136: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/137.png'),
    262137: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/138.png'),
    262138: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/139.png'),
    262139: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/140.png'),
    262140: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/141.png'),
    262141: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/142.png'),
    262142: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/143.png'),
    262143: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/144.png'),
    262144: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/145.png'),
    262145: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/146.png'),
    262146: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/147.png'),
    262147: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/148.png'),
    262148: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/149.png'),
    262149: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/150.png'),
    262150: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/151.png'),
    262151: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/152.png'),
    262152: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/153.png'),
    262153: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/154.png'),
    262154: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/155.png'),
    262155: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/156.png'),
    262156: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/157.png'),
    262157: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/158.png'),
    262158: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/159.png'),
    262159: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/160.png'),
    262160: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/161.png'),
    262161: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/162.png'),
    262162: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/163.png'),
    262163: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/164.png'),
    262164: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/165.png'),
    262165: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/166.png'),
    262166: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/167.png'),
    262167: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/168.png'),
    262168: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/169.png'),
    262169: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/170.png'),
    262170: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/171.png'),
    262171: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/172.png'),
    262172: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/173.png'),
    262173: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/174.png'),
    262174: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/175.png'),
    262175: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/176.png'),
    262176: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/177.png'),
    262177: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/178.png'),
    262178: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/179.png'),
    262179: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/180.png'),
    262180: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/181.png'),
    262181: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/182.png'),
    262182: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/183.png'),
    262183: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/184.png'),
    262184: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/185.png'),
    262185: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/186.png'),
    262186: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/187.png'),
    262187: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/188.png'),
    262188: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/189.png'),
    262189: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/190.png'),
    262190: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/191.png'),
    262191: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/192.png'),
    262192: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/193.png'),
    262193: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/194.png'),
    262194: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/195.png'),
    262195: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/196.png'),
    262196: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/197.png'),
    262197: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/198.png'),
    262198: require('../../../../assets/extracted/dragons/meteor/sprites/DefineSprite_262/199.png'),

    // DefineSprite_548 (94 quadros)
    548000: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/1.png'),
    548001: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/2.png'),
    548002: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/3.png'),
    548003: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/4.png'),
    548004: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/5.png'),
    548005: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/6.png'),
    548006: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/7.png'),
    548007: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/8.png'),
    548008: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/9.png'),
    548009: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/10.png'),
    548010: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/11.png'),
    548011: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/12.png'),
    548012: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/13.png'),
    548013: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/14.png'),
    548014: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/15.png'),
    548015: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/16.png'),
    548016: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/17.png'),
    548017: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/18.png'),
    548018: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/19.png'),
    548019: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/20.png'),
    548020: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/21.png'),
    548021: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/22.png'),
    548022: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/23.png'),
    548023: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/24.png'),
    548024: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/25.png'),
    548025: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/26.png'),
    548026: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/27.png'),
    548027: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/28.png'),
    548028: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/29.png'),
    548029: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/30.png'),
    548030: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/31.png'),
    548031: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/32.png'),
    548032: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/33.png'),
    548033: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/34.png'),
    548034: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/35.png'),
    548035: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/36.png'),
    548036: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/37.png'),
    548037: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/38.png'),
    548038: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/39.png'),
    548039: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/40.png'),
    548040: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/41.png'),
    548041: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/42.png'),
    548042: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/43.png'),
    548043: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/44.png'),
    548044: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/45.png'),
    548045: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/46.png'),
    548046: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/47.png'),
    548047: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/48.png'),
    548048: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/49.png'),
    548049: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/50.png'),
    548050: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/51.png'),
    548051: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/52.png'),
    548052: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/53.png'),
    548053: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/54.png'),
    548054: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/55.png'),
    548055: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/56.png'),
    548056: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/57.png'),
    548057: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/58.png'),
    548058: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/59.png'),
    548059: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/60.png'),
    548060: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/61.png'),
    548061: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/62.png'),
    548062: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/63.png'),
    548063: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/64.png'),
    548064: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/65.png'),
    548065: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/66.png'),
    548066: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/67.png'),
    548067: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/68.png'),
    548068: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/69.png'),
    548069: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/70.png'),
    548070: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/71.png'),
    548071: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/72.png'),
    548072: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/73.png'),
    548073: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/74.png'),
    548074: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/75.png'),
    548075: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/76.png'),
    548076: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/77.png'),
    548077: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/78.png'),
    548078: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/79.png'),
    548079: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/80.png'),
    548080: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/81.png'),
    548081: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/82.png'),
    548082: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/83.png'),
    548083: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/84.png'),
    548084: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/85.png'),
    548085: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/86.png'),
    548086: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/87.png'),
    548087: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/88.png'),
    548088: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/89.png'),
    548089: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/90.png'),
    548090: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/91.png'),
    548091: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/92.png'),
    548092: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/93.png'),
    548093: require('../../../../assets/extracted/dragons/atlas/sprites/DefineSprite_548/94.png'),

    // DefineSprite_500160 (2 quadros)
    500160000: require('../../../../assets/extracted/buildings/breeding-nest/sprites/DefineSprite_50_0160_breeding_nest/1.png'),
    500160001: require('../../../../assets/extracted/buildings/breeding-nest/sprites/DefineSprite_50_0160_breeding_nest/2.png'),
});

export function describePack(): readonly string[] {
    return Object.freeze(
        INITIAL_ASSET_PACK.map(entry => entry.key + ' (' + entry.kind + ', layer ' + entry.layer + ')')
    );
}

export { createSpriteDescriptor };
