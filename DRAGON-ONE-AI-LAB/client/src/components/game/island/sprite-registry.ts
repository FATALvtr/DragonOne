/**
 * Registro de sprites: descritores, papel, camada e placement.
 *
 * @dragon-one:mask-system
 * Gerado por tools/setup-mask-system.mjs — não editar o cabeçalho.
 */

import type { GridFootprint } from './island-grid';

export type SpriteKind = 'dragon' | 'habitat' | 'building' | 'decoration' | 'island';

/** Papel no palco. 'floor' empilha; 'mask' cobre e é recortada por célula. */
export type SpriteRole = 'floor' | 'mask';

export interface SpriteAnchor {
    readonly x: number;
    readonly y: number;
}

export interface StagePlacement {
    readonly x: number;
    readonly y: number;
    readonly scaleX?: number;
    readonly scaleY?: number;
}

export interface SpriteDescriptor {
    readonly key: string;
    readonly kind: SpriteKind;
    readonly role: SpriteRole;
    /** Profundidade do SWF. Menor desenha antes. 0 = fora da pilha. */
    readonly layer: number;
    readonly placement: StagePlacement;
    readonly frames: readonly (number | null)[];
    readonly frameDurationMs: number;
    readonly anchor: SpriteAnchor;
    readonly footprintTiles: GridFootprint;
    readonly sortOffset: number;
}

export interface SpritePackEntry {
    readonly key: string;
    readonly kind: SpriteKind;
    readonly role?: SpriteRole;
    readonly layer?: number;
    readonly placement?: StagePlacement;
    readonly frames?: readonly (number | null)[];
    readonly frameDurationMs?: number;
    readonly anchor?: SpriteAnchor;
    readonly footprintTiles?: GridFootprint;
    readonly sortOffset?: number;
}

export class SpriteRegistryError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'SpriteRegistryError';
    }
}

const DEFAULT_ANCHOR: SpriteAnchor = Object.freeze({ x: 0.5, y: 1 });
const DEFAULT_FRAME_DURATION_MS = 120;
const KEY_PATTERN = /^[a-z0-9][a-z0-9._-]{0,79}$/;

function normalizeAnchor(anchor: SpriteAnchor | undefined): SpriteAnchor {
    if (!anchor) return DEFAULT_ANCHOR;

    const clamp = (value: number, fallback: number): number =>
        Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;

    return Object.freeze({ x: clamp(anchor.x, DEFAULT_ANCHOR.x), y: clamp(anchor.y, DEFAULT_ANCHOR.y) });
}

function normalizeFootprint(footprint: GridFootprint | undefined): GridFootprint {
    const safe = (value: number | undefined): number =>
        typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : 1;

    return Object.freeze({ width: safe(footprint?.width), height: safe(footprint?.height) });
}

function normalizePlacement(placement: StagePlacement | undefined): StagePlacement {
    const finite = (value: unknown, fallback: number): number =>
        typeof value === 'number' && Number.isFinite(value) ? value : fallback;

    return Object.freeze({
        x: finite(placement?.x, 0),
        y: finite(placement?.y, 0),
        scaleX: finite(placement?.scaleX, 1),
        scaleY: finite(placement?.scaleY, 1)
    });
}

export function createSpriteDescriptor(entry: SpritePackEntry): SpriteDescriptor {
    if (!KEY_PATTERN.test(entry.key)) {
        throw new SpriteRegistryError('Chave de sprite inválida: ' + entry.key);
    }

    const frames = entry.frames && entry.frames.length > 0 ? entry.frames : [null];

    return Object.freeze({
        key: entry.key,
        kind: entry.kind,
        role: entry.role === 'mask' ? 'mask' : 'floor',
        layer: typeof entry.layer === 'number' && Number.isSafeInteger(entry.layer) ? entry.layer : 0,
        placement: normalizePlacement(entry.placement),
        frames: Object.freeze([...frames]),
        frameDurationMs:
            typeof entry.frameDurationMs === 'number' && entry.frameDurationMs > 0
                ? entry.frameDurationMs
                : DEFAULT_FRAME_DURATION_MS,
        anchor: normalizeAnchor(entry.anchor),
        footprintTiles: normalizeFootprint(entry.footprintTiles),
        sortOffset: typeof entry.sortOffset === 'number' && Number.isFinite(entry.sortOffset) ? entry.sortOffset : 0
    });
}

export class SpriteRegistry {
    private readonly sprites = new Map<string, SpriteDescriptor>();

    register(entry: SpritePackEntry): SpriteDescriptor {
        const descriptor = createSpriteDescriptor(entry);
        this.sprites.set(descriptor.key, descriptor);
        return descriptor;
    }

    registerPack(entries: readonly SpritePackEntry[]): number {
        let count = 0;

        for (const entry of entries) {
            this.register(entry);
            count += 1;
        }

        return count;
    }

    get(key: string): SpriteDescriptor | null {
        return this.sprites.get(key) ?? null;
    }

    require(key: string): SpriteDescriptor {
        const descriptor = this.get(key);
        if (!descriptor) throw new SpriteRegistryError('Sprite não registrado: ' + key);
        return descriptor;
    }

    has(key: string): boolean {
        return this.sprites.has(key);
    }

    keys(): readonly string[] {
        return Object.freeze([...this.sprites.keys()].sort());
    }

    missingFrames(): readonly string[] {
        return Object.freeze(
            [...this.sprites.values()]
                .filter(descriptor => descriptor.frames.every(frame => frame === null))
                .map(descriptor => descriptor.key)
                .sort()
        );
    }

    size(): number {
        return this.sprites.size;
    }

    clear(): void {
        this.sprites.clear();
    }
}

export const spriteRegistry = new SpriteRegistry();
