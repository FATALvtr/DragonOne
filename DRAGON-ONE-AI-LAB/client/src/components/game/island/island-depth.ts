/**
 * Ordenação por profundidade isométrica.
 *
 * @dragon-one:mask-system
 * Gerado por tools/setup-mask-system.mjs — não editar o cabeçalho.
 */

import type { GridFootprint, GridPosition } from './island-grid';
import { effectiveFootprint } from './island-grid';

export interface DepthSortable {
    readonly id: string;
    readonly position: GridPosition;
    readonly footprint: GridFootprint;
    readonly sortOffset?: number;
}

export function isometricDepth(object: DepthSortable): number {
    const size = effectiveFootprint(object.footprint, object.position.rotation);

    return (
        object.position.x + size.width - 1 +
        object.position.y + size.height - 1 +
        (object.sortOffset ?? 0)
    );
}

export function compareDepth(a: DepthSortable, b: DepthSortable): number {
    const delta = isometricDepth(a) - isometricDepth(b);
    if (delta !== 0) return delta;

    if (a.position.y !== b.position.y) return a.position.y - b.position.y;
    if (a.position.x !== b.position.x) return a.position.x - b.position.x;

    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function sortByDepth<T extends DepthSortable>(objects: readonly T[]): readonly T[] {
    return Object.freeze([...objects].sort(compareDepth));
}
