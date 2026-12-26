/**
 * Adaptadores: registros da API para objetos de cena.
 *
 * @dragon-one:mask-system
 * Gerado por tools/setup-mask-system.mjs — não editar o cabeçalho.
 */

import type { GridFootprint, GridPosition, GridRotation } from './island-grid';
import { isGridRotation } from './island-grid';
import type { SpriteKind } from './sprite-registry';

export interface RawPositionLike {
    readonly x?: unknown;
    readonly y?: unknown;
    readonly rotation?: unknown;
}

export interface RawConfigLike {
    readonly footprint?: { readonly width?: unknown; readonly height?: unknown } | null;
    readonly spriteKey?: unknown;
    readonly sortOffset?: unknown;
}

export interface RawPlaceableLike {
    readonly id?: unknown;
    readonly building_key?: unknown;
    readonly name?: unknown;
    readonly level?: unknown;
    readonly state?: unknown;
    readonly position?: RawPositionLike | null;
    readonly config?: RawConfigLike | null;
}

export interface RawDragonLike {
    readonly ownership_id?: unknown;
    readonly name?: unknown;
    readonly level?: unknown;
    readonly world_habitat_id?: unknown;
    readonly habitat_id?: unknown;
}

export interface SceneObject {
    readonly id: string;
    readonly kind: SpriteKind;
    readonly spriteKey: string;
    readonly label: string;
    readonly position: GridPosition;
    readonly footprint: GridFootprint;
    readonly sortOffset: number;
    readonly unplaced: boolean;
}

const FALLBACK_FOOTPRINT: GridFootprint = Object.freeze({ width: 1, height: 1 });

function readPositiveInteger(value: unknown, fallback = 1): number {
    return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : fallback;
}

export function toGridPosition(raw: RawPositionLike | null | undefined): GridPosition | null {
    if (!raw) return null;

    const x = raw.x;
    const y = raw.y;

    if (typeof x !== 'number' || !Number.isSafeInteger(x)) return null;
    if (typeof y !== 'number' || !Number.isSafeInteger(y)) return null;

    const rotation: GridRotation = isGridRotation(raw.rotation) ? raw.rotation : 0;

    return { x, y, rotation };
}

export function toFootprint(raw: RawConfigLike | null | undefined): GridFootprint {
    const width = readPositiveInteger(raw?.footprint?.width);
    const height = readPositiveInteger(raw?.footprint?.height);

    return width === 1 && height === 1 ? FALLBACK_FOOTPRINT : { width, height };
}

export function toBuildingObject(raw: RawPlaceableLike): SceneObject | null {
    if (typeof raw.id !== 'number' && typeof raw.id !== 'string') return null;

    const position = toGridPosition(raw.position);
    const buildingKey = String(raw.building_key ?? 'unknown');

    return {
        id: 'building:' + String(raw.id),
        kind: buildingKey === 'habitat' ? 'habitat' : 'building',
        spriteKey:
            typeof raw.config?.spriteKey === 'string' && raw.config.spriteKey.length > 0
                ? raw.config.spriteKey
                : 'building.' + buildingKey,
        label: typeof raw.name === 'string' ? raw.name : buildingKey,
        position: position ?? { x: 0, y: 0, rotation: 0 },
        footprint: toFootprint(raw.config),
        sortOffset:
            typeof raw.config?.sortOffset === 'number' && Number.isFinite(raw.config.sortOffset)
                ? raw.config.sortOffset
                : 0,
        unplaced: position === null
    };
}

export function toDragonObjects(
    dragons: readonly RawDragonLike[],
    habitatPositions: ReadonlyMap<string, GridPosition>
): readonly SceneObject[] {
    const usedSlots = new Map<string, number>();
    const objects: SceneObject[] = [];

    for (const dragon of dragons) {
        const habitatId = dragon.world_habitat_id ?? dragon.habitat_id;
        if (habitatId === undefined || habitatId === null) continue;

        const habitatKey = String(habitatId);
        const anchor = habitatPositions.get(habitatKey);
        if (!anchor) continue;

        const slot = usedSlots.get(habitatKey) ?? 0;
        usedSlots.set(habitatKey, slot + 1);

        objects.push({
            id: 'dragon:' + String(dragon.ownership_id),
            kind: 'dragon',
            spriteKey: 'dragon.' + String(dragon.ownership_id),
            label: typeof dragon.name === 'string' ? dragon.name : 'Dragão',
            position: { x: anchor.x, y: anchor.y, rotation: anchor.rotation },
            footprint: FALLBACK_FOOTPRINT,
            sortOffset: 0.25 + slot * 0.25,
            unplaced: false
        });
    }

    return objects;
}
