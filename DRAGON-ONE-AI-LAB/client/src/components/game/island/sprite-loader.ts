/**
 * Resolução de quadros. Puro: recebe o resolvedor, não importa react-native.
 *
 * @dragon-one:mask-system
 * Gerado por tools/setup-mask-system.mjs — não editar o cabeçalho.
 */

import type { SpriteDescriptor, SpriteRegistry } from './sprite-registry';

export interface ResolvedSprite {
    readonly uri: string;
    readonly width: number;
    readonly height: number;
}

export type SpriteModuleResolver = (moduleId: number) => ResolvedSprite | null;

export type SpriteLoadFailure = 'SPRITE_UNREGISTERED' | 'FRAME_MISSING' | 'UNRESOLVABLE_MODULE';

export type SpriteLoadResult =
    | { readonly ok: true; readonly sprite: ResolvedSprite; readonly frameIndex: number }
    | { readonly ok: false; readonly reason: SpriteLoadFailure };

export interface SpriteLoader {
    resolveFrame(key: string, frameIndex: number): SpriteLoadResult;
    frameForTime(key: string, elapsedMs: number): number;
    layerFrame(key: string, masterFrameIndex: number): number;
}

export function normalizeFrameIndex(descriptor: SpriteDescriptor, frameIndex: number): number {
    if (descriptor.frames.length === 0) return 0;
    if (!Number.isFinite(frameIndex)) return 0;

    const size = descriptor.frames.length;
    const truncated = Math.trunc(frameIndex);

    return ((truncated % size) + size) % size;
}

export function createSpriteLoader(
    registry: SpriteRegistry,
    resolver: SpriteModuleResolver
): SpriteLoader {
    return {
        resolveFrame(key, frameIndex) {
            const descriptor = registry.get(key);
            if (!descriptor) return { ok: false, reason: 'SPRITE_UNREGISTERED' };

            const safeIndex = normalizeFrameIndex(descriptor, frameIndex);
            const moduleId = descriptor.frames[safeIndex];

            if (moduleId === null || moduleId === undefined) {
                return { ok: false, reason: 'FRAME_MISSING' };
            }

            const sprite = resolver(moduleId);
            if (!sprite) return { ok: false, reason: 'UNRESOLVABLE_MODULE' };

            return { ok: true, sprite, frameIndex: safeIndex };
        },

        frameForTime(key, elapsedMs) {
            const descriptor = registry.get(key);
            if (!descriptor || descriptor.frames.length <= 1) return 0;

            const step = Math.floor(Math.max(0, elapsedMs) / descriptor.frameDurationMs);

            return step % descriptor.frames.length;
        },

        layerFrame(key, masterFrameIndex) {
            const descriptor = registry.get(key);
            if (!descriptor || descriptor.frames.length <= 1) return 0;

            return normalizeFrameIndex(descriptor, masterFrameIndex);
        }
    };
}
