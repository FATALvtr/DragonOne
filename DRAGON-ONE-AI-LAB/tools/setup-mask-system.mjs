#!/usr/bin/env node
/**
 * setup-mask-system.mjs
 * Instala o palco fixo da ilha e o sistema de máscara de áreas bloqueadas.
 *
 * - cria diretórios ausentes
 * - escrita atômica (tmp + rename) em todo arquivo
 * - backup .bak-<timestamp> antes de sobrescrever arquivo existente
 * - marcador "@dragon-one:mask-system" evita reaplicação
 * - confere a árvore de assets e avisa divergência de contagem
 * - imprime checklist final
 *
 * Idempotente: rodar duas vezes não duplica nem destrói nada.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const ISLAND_DIR = path.join(ROOT, 'client', 'src', 'components', 'game', 'island');
const TEST_DIR = path.join(ROOT, 'client', 'test');
const ASSETS_DIR = path.join(ROOT, 'client', 'assets', 'extracted');

const MARKER = '@dragon-one:mask-system';
const STAMP = new Date().toISOString().replace(/[:.]/g, '-');

const created = [];
const modified = [];
const skipped = [];
const warnings = [];
const failures = [];

function ensureDir(dir) {
    if (fs.existsSync(dir)) return true;

    try {
        fs.mkdirSync(dir, { recursive: true });
        created.push(path.relative(ROOT, dir) + '/');
        return true;
    } catch (error) {
        failures.push('diretório ' + path.relative(ROOT, dir) + ': ' + error.message);
        return false;
    }
}

function writeAtomic(target, content) {
    const tmp = target + '.tmp-' + process.pid;

    fs.writeFileSync(tmp, content, 'utf8');
    fs.renameSync(tmp, target);
}

function writeFile(relativePath, content, { replace = true } = {}) {
    const target = path.join(ROOT, relativePath);
    const exists = fs.existsSync(target);

    if (exists) {
        const current = fs.readFileSync(target, 'utf8');

        if (current.includes(MARKER)) {
            skipped.push(relativePath + ' (já aplicado)');
            return;
        }

        if (!replace) {
            skipped.push(relativePath + ' (existente preservado)');
            return;
        }

        fs.copyFileSync(target, target + '.bak-' + STAMP);
        modified.push(relativePath + ' (backup .bak-' + STAMP + ')');
    } else {
        created.push(relativePath);
    }

    writeAtomic(target, content);
}

function header(title) {
    return (
        '/**\n' +
        ' * ' + title + '\n' +
        ' *\n' +
        ' * ' + MARKER + '\n' +
        ' * Gerado por tools/setup-mask-system.mjs — não editar o cabeçalho.\n' +
        ' */\n\n'
    );
}

/* ------------------------------------------------------------------ */
/* Assets                                                              */
/* ------------------------------------------------------------------ */

const ASSET_GROUPS = [
    { dir: 'islands/asgard/sprites/DefineSprite_700', id: 700, count: 99 },
    { dir: 'islands/asgard/sprites/DefineSprite_701', id: 701, count: 100 },
    { dir: 'islands/asgard/sprites/DefineSprite_702', id: 702, count: 1 },
    { dir: 'islands/asgard/sprites/DefineSprite_703_0158_asgard_island_b', id: 703, count: 2 },
    { dir: 'dragons/meteor/sprites/DefineSprite_262', id: 262, count: 199 },
    { dir: 'dragons/atlas/sprites/DefineSprite_548', id: 548, count: 94 },
    { dir: 'buildings/breeding-nest/sprites/DefineSprite_50_0160_breeding_nest', id: 500160, count: 2 }
];

const ASSET_PREFIX = '../../../../assets/extracted/';

function checkAssets() {
    if (!fs.existsSync(ASSETS_DIR)) {
        warnings.push('client/assets/extracted não existe: os require() vão falhar até os PNGs chegarem');
        return;
    }

    for (const group of ASSET_GROUPS) {
        const dir = path.join(ASSETS_DIR, group.dir);

        if (!fs.existsSync(dir)) {
            warnings.push('ausente: assets/extracted/' + group.dir);
            continue;
        }

        const pngs = fs.readdirSync(dir).filter(name => name.toLowerCase().endsWith('.png'));

        if (pngs.length !== group.count) {
            warnings.push(
                'contagem divergente em ' + group.dir + ': esperado ' + group.count + ', encontrado ' + pngs.length
            );
        }
    }
}

function buildFrameModules() {
    const lines = [];

    for (const group of ASSET_GROUPS) {
        lines.push('    // DefineSprite_' + group.id + ' (' + group.count + ' quadros)');

        for (let index = 1; index <= group.count; index += 1) {
            const key = group.id * 1000 + (index - 1);
            lines.push("    " + key + ": require('" + ASSET_PREFIX + group.dir + '/' + index + ".png'),");
        }

        lines.push('');
    }

    return lines.join('\n').replace(/\n+$/, '');
}

/* ------------------------------------------------------------------ */
/* Conteúdos                                                           */
/* ------------------------------------------------------------------ */

const SPRITE_REGISTRY = header('Registro de sprites: descritores, papel, camada e placement.') + `import type { GridFootprint } from './island-grid';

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
`;

const SPRITE_LOADER = header('Resolução de quadros. Puro: recebe o resolvedor, não importa react-native.') + `import type { SpriteDescriptor, SpriteRegistry } from './sprite-registry';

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
`;

const ISLAND_STAGE = header('Geometria do palco fixo e recorte da máscara por célula.') + `export interface StageSize {
    readonly width: number;
    readonly height: number;
}

export interface StagePlacement {
    readonly x: number;
    readonly y: number;
}

export interface StageRect {
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
}

export function assertStage(stage: StageSize): void {
    if (!Number.isSafeInteger(stage.width) || !Number.isSafeInteger(stage.height)) {
        throw new Error('Palco inválido: ' + stage.width + 'x' + stage.height);
    }
    if (stage.width <= 0 || stage.height <= 0) {
        throw new Error('Palco inválido: ' + stage.width + 'x' + stage.height);
    }
}

export function stageRect(
    stage: StageSize,
    zoom: number,
    origin: { readonly x: number; readonly y: number }
): StageRect {
    assertStage(stage);

    return { left: origin.x, top: origin.y, width: stage.width * zoom, height: stage.height * zoom };
}

export function layerRect(
    placement: StagePlacement,
    stage: StageSize,
    zoom: number,
    origin: { readonly x: number; readonly y: number }
): StageRect {
    const base = stageRect(stage, zoom, origin);

    return {
        left: base.left + placement.x * zoom,
        top: base.top + placement.y * zoom,
        width: base.width,
        height: base.height
    };
}

/** Aproximação linear: só serve de fallback quando a tabela exata não existe. */
export function cellRectInStage(
    cell: { readonly x: number; readonly y: number },
    stage: StageSize,
    layout: StageSize
): StageRect {
    assertStage(stage);
    assertStage(layout);

    const width = stage.width / layout.width;
    const height = stage.height / layout.height;

    return { left: cell.x * width, top: cell.y * height, width, height };
}

/** Quadrado da máscara como está no SWF, em pixels de palco. */
export interface MaskCell {
    readonly x: number;
    readonly y: number;
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
}

export type MaskCellIndex = ReadonlyMap<string, StageRect>;

function maskKey(x: number, y: number): string {
    return x + ':' + y;
}

export function buildMaskIndex(cells: readonly MaskCell[]): MaskCellIndex {
    const index = new Map<string, StageRect>();

    for (const cell of cells) {
        if (!Number.isSafeInteger(cell.x) || !Number.isSafeInteger(cell.y)) continue;
        if (!Number.isFinite(cell.width) || !Number.isFinite(cell.height)) continue;
        if (cell.width <= 0 || cell.height <= 0) continue;

        index.set(maskKey(cell.x, cell.y), {
            left: cell.left,
            top: cell.top,
            width: cell.width,
            height: cell.height
        });
    }

    return index;
}

/**
 * Retângulo do quadrado da máscara para uma célula.
 * Usa o valor exato do SWF; cai na divisão linear apenas com índice vazio.
 */
export function maskRectFor(
    cell: { readonly x: number; readonly y: number },
    stage: StageSize,
    layout: StageSize,
    index: MaskCellIndex
): StageRect | null {
    const exact = index.get(maskKey(cell.x, cell.y));
    if (exact) return exact;

    return index.size === 0 ? cellRectInStage(cell, stage, layout) : null;
}
`;

const ISLAND_DEPTH = header('Ordenação por profundidade isométrica.') + `import type { GridFootprint, GridPosition } from './island-grid';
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
`;

const ISLAND_CAMERA = header('Câmera de viewport: escala e translação sobre coordenadas de mundo.') + `import type { ScreenPoint } from './island-projection';

export interface IslandCameraConfig {
    readonly zoom?: number;
    readonly minZoom?: number;
    readonly maxZoom?: number;
    readonly centerX?: number;
    readonly centerY?: number;
    readonly viewportWidth?: number;
    readonly viewportHeight?: number;
}

const DEFAULT_MIN_ZOOM = 0.35;
const DEFAULT_MAX_ZOOM = 2.5;

export class IslandCamera {
    private zoomValue: number;
    private center: ScreenPoint;
    private viewport: { width: number; height: number };

    readonly minZoom: number;
    readonly maxZoom: number;

    constructor(config: IslandCameraConfig = {}) {
        this.minZoom = Math.max(0.01, config.minZoom ?? DEFAULT_MIN_ZOOM);
        this.maxZoom = Math.max(this.minZoom, config.maxZoom ?? DEFAULT_MAX_ZOOM);
        this.zoomValue = this.clampZoom(config.zoom ?? 1);
        this.center = { x: config.centerX ?? 0, y: config.centerY ?? 0 };
        this.viewport = {
            width: Math.max(0, config.viewportWidth ?? 0),
            height: Math.max(0, config.viewportHeight ?? 0)
        };
    }

    get zoom(): number {
        return this.zoomValue;
    }

    get centerX(): number {
        return this.center.x;
    }

    get centerY(): number {
        return this.center.y;
    }

    get viewportWidth(): number {
        return this.viewport.width;
    }

    get viewportHeight(): number {
        return this.viewport.height;
    }

    clampZoom(zoom: number): number {
        if (!Number.isFinite(zoom)) return this.minZoom;
        return Math.min(this.maxZoom, Math.max(this.minZoom, zoom));
    }

    setZoom(zoom: number): number {
        this.zoomValue = this.clampZoom(zoom);
        return this.zoomValue;
    }

    zoomIn(factor = 1.2): number {
        return this.setZoom(this.zoomValue * Math.abs(factor));
    }

    zoomOut(factor = 1.2): number {
        return this.setZoom(this.zoomValue / Math.max(0.0001, Math.abs(factor)));
    }

    setCenter(x: number, y: number): void {
        if (Number.isFinite(x)) this.center = { ...this.center, x };
        if (Number.isFinite(y)) this.center = { ...this.center, y };
    }

    panBy(deltaX: number, deltaY: number): void {
        if (!Number.isFinite(deltaX) || !Number.isFinite(deltaY)) return;

        this.center = {
            x: this.center.x - deltaX / this.zoomValue,
            y: this.center.y - deltaY / this.zoomValue
        };
    }

    setViewport(width: number, height: number): void {
        this.viewport = { width: Math.max(0, width), height: Math.max(0, height) };
    }

    worldToViewport(point: ScreenPoint): ScreenPoint {
        return {
            x: (point.x - this.center.x) * this.zoomValue + this.viewport.width / 2,
            y: (point.y - this.center.y) * this.zoomValue + this.viewport.height / 2
        };
    }

    viewportToWorld(point: ScreenPoint): ScreenPoint {
        return {
            x: (point.x - this.viewport.width / 2) / this.zoomValue + this.center.x,
            y: (point.y - this.viewport.height / 2) / this.zoomValue + this.center.y
        };
    }
}
`;

const ISLAND_ADAPTERS = header('Adaptadores: registros da API para objetos de cena.') + `import type { GridFootprint, GridPosition, GridRotation } from './island-grid';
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
`;

const ASSETS_PACK = header('Pacote de sprites, palco fixo e tabela da máscara.') + `import type { SpritePackEntry, SpriteRegistry } from './sprite-registry';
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
__FRAME_MODULES__
});

export function describePack(): readonly string[] {
    return Object.freeze(
        INITIAL_ASSET_PACK.map(entry => entry.key + ' (' + entry.kind + ', layer ' + entry.layer + ')')
    );
}

export { createSpriteDescriptor };
`;

const ISLAND_SCENE = header('Cena isométrica: palco, máscara, animação e câmera.') + `import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Image,
    PanResponder,
    StyleSheet,
    Text,
    View,
    type GestureResponderEvent,
    type LayoutChangeEvent
} from 'react-native';

import { IslandCamera } from './island-camera';
import { compareDepth } from './island-depth';
import type { GridFootprint, GridPosition, IslandGridConfig } from './island-grid';
import { buildOccupancyGrid, findOccupantAt, validateOccupantSet } from './island-grid';
import { gridToScreen, screenToNearestGrid, type IslandProjectionConfig } from './island-projection';
import { layerRect, maskRectFor, stageRect, type MaskCellIndex, type StageSize } from './island-stage';
import type { SceneObject } from './island-adapters';
import { createSpriteLoader, type SpriteLoader } from './sprite-loader';
import { spriteRegistry } from './sprite-registry';

const ANIMATION_TICK_MS = 33;

export interface IslandCameraOptions {
    readonly initialZoom?: number;
    readonly minZoom?: number;
    readonly maxZoom?: number;
}

export interface IslandSceneProps {
    readonly layout: IslandGridConfig;
    readonly projection: IslandProjectionConfig;
    readonly islandLayers?: readonly SceneObject[];
    readonly islandStage?: StageSize;
    readonly islandBaseKey?: string;
    readonly maskKey?: string;
    readonly maskVisible?: boolean;
    readonly blockedCells?: readonly { readonly x: number; readonly y: number }[];
    readonly maskCellIndex?: MaskCellIndex;
    readonly buildings: readonly SceneObject[];
    readonly habitats: readonly SceneObject[];
    readonly dragons: readonly SceneObject[];
    readonly selectedObjectId: string | null;
    readonly onObjectPress?: (objectId: string) => void;
    readonly onGridPress?: (cell: { readonly x: number; readonly y: number }) => void;
    readonly camera?: IslandCameraOptions;
    readonly onCameraChange?: (state: { readonly zoom: number }) => void;
}

const OBJECT_STYLE_BY_KIND = {
    building: 1,
    habitat: 1,
    dragon: 0.72,
    decoration: 0.8,
    island: 1
} as const;

interface SceneSpriteProps {
    readonly objectId: string;
    readonly spriteKey: string;
    readonly label: string;
    readonly frameIndex: number;
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
    readonly selected: boolean;
    readonly loader: SpriteLoader;
    readonly onPress: (objectId: string) => void;
}

const SceneSprite = React.memo(function SceneSprite({
    objectId,
    spriteKey,
    label,
    frameIndex,
    left,
    top,
    width,
    height,
    selected,
    loader,
    onPress
}: SceneSpriteProps) {
    const frame = loader.resolveFrame(spriteKey, frameIndex);
    const handlePress = useCallback(() => onPress(objectId), [objectId, onPress]);

    return (
        <View style={[styles.object, { left, top, width, height }]} pointerEvents="box-none">
            {frame.ok ? (
                <Image
                    source={{ uri: frame.sprite.uri }}
                    style={[StyleSheet.absoluteFillObject, selected ? styles.selected : null]}
                    resizeMode="contain"
                    accessible
                    accessibilityLabel={label}
                    onStartShouldSetResponder={() => true}
                    onResponderRelease={handlePress}
                />
            ) : (
                <View
                    style={[styles.placeholder, selected ? styles.selected : null]}
                    onStartShouldSetResponder={() => true}
                    onResponderRelease={handlePress}
                >
                    <Text style={styles.placeholderLabel} numberOfLines={2}>
                        {label}
                    </Text>
                </View>
            )}
        </View>
    );
});

export function IslandScene({
    layout,
    projection,
    islandLayers = [],
    islandStage,
    islandBaseKey,
    maskKey,
    maskVisible = true,
    blockedCells = [],
    maskCellIndex,
    buildings,
    habitats,
    dragons,
    selectedObjectId,
    onObjectPress,
    onGridPress,
    camera: cameraOptions,
    onCameraChange
}: IslandSceneProps) {
    const [viewport, setViewport] = useState({ width: 0, height: 0 });
    const [zoom, setZoom] = useState(cameraOptions?.initialZoom ?? 1);
    const [clock, setClock] = useState(() => Date.now());
    const originRef = useRef(Date.now());

    const cameraRef = useRef<IslandCamera | null>(null);
    if (cameraRef.current === null) {
        cameraRef.current = new IslandCamera({
            zoom: cameraOptions?.initialZoom,
            minZoom: cameraOptions?.minZoom,
            maxZoom: cameraOptions?.maxZoom
        });
    }
    const camera = cameraRef.current;

    useEffect(() => {
        const center = gridToScreen({ x: layout.width / 2, y: layout.height / 2, rotation: 0 }, projection);

        camera.setViewport(viewport.width, viewport.height);
        camera.setCenter(center.x, center.y);
    }, [camera, layout.width, layout.height, projection, viewport.height, viewport.width]);

    const allObjects = useMemo<readonly SceneObject[]>(
        () => Object.freeze([...buildings, ...habitats, ...dragons]),
        [buildings, habitats, dragons]
    );

    const occupants = useMemo(
        () =>
            Object.freeze(
                allObjects.map(object => ({
                    id: object.id,
                    position: object.position,
                    footprint: object.footprint
                }))
            ),
        [allObjects]
    );

    const consistency = useMemo(() => validateOccupantSet(layout, occupants), [layout, occupants]);
    const occupancy = useMemo(() => buildOccupancyGrid(layout, occupants), [layout, occupants]);

    const loader = useMemo(
        () =>
            createSpriteLoader(spriteRegistry, moduleId => {
                const resolved = Image.resolveAssetSource(moduleId);

                return resolved?.uri
                    ? { uri: resolved.uri, width: resolved.width, height: resolved.height }
                    : null;
            }),
        []
    );

    const ordered = useMemo(
        () =>
            Object.freeze(
                [...allObjects].sort((a, b) =>
                    compareDepth(
                        { id: a.id, position: a.position, footprint: a.footprint, sortOffset: a.sortOffset },
                        { id: b.id, position: b.position, footprint: b.footprint, sortOffset: b.sortOffset }
                    )
                )
            ),
        [allObjects]
    );

    const hasAnimation = useMemo(
        () => ordered.some(object => (spriteRegistry.get(object.spriteKey)?.frames.length ?? 0) > 1),
        [ordered]
    );

    useEffect(() => {
        if (!hasAnimation) return;

        let timer: ReturnType<typeof setTimeout> | null = null;
        let active = true;

        const step = () => {
            if (!active) return;
            setClock(Date.now());
            timer = setTimeout(step, ANIMATION_TICK_MS);
        };

        timer = setTimeout(step, ANIMATION_TICK_MS);

        return () => {
            active = false;
            if (timer) clearTimeout(timer);
        };
    }, [hasAnimation]);

    const elapsed = clock - originRef.current;

    const islandMasterKey = islandBaseKey ?? null;
    const islandFrameIndex = islandMasterKey ? loader.frameForTime(islandMasterKey, elapsed) : 0;
    const stageOrigin = camera.worldToViewport(gridToScreen({ x: 0, y: 0, rotation: 0 }, projection));

    const pinch = useRef<{ distance: number; zoom: number } | null>(null);

    const applyZoom = useCallback(
        (next: number) => {
            const applied = camera.setZoom(next);
            setZoom(applied);
            onCameraChange?.({ zoom: applied });
        },
        [camera, onCameraChange]
    );

    const responder = useMemo(
        () =>
            PanResponder.create({
                onStartShouldSetPanResponder: () => true,
                onMoveShouldSetPanResponder: () => true,
                onPanResponderGrant: event => {
                    if (event.nativeEvent.touches.length >= 2) {
                        pinch.current = { distance: touchDistance(event), zoom: camera.zoom };
                    }
                },
                onPanResponderMove: event => {
                    const touches = event.nativeEvent.touches;

                    if (touches.length >= 2 && pinch.current) {
                        applyZoom(pinch.current.zoom * (touchDistance(event) / Math.max(1, pinch.current.distance)));
                        return;
                    }

                    if (touches.length === 1) {
                        const touch = touches[0];
                        camera.panBy(touch.locationX - touch.pageX, touch.locationY - touch.pageY);
                    }
                },
                onPanResponderRelease: () => {
                    pinch.current = null;
                }
            }),
        [applyZoom, camera]
    );

    const handleLayout = useCallback((event: LayoutChangeEvent) => {
        const { width, height } = event.nativeEvent.layout;
        setViewport({ width, height });
    }, []);

    const handleObjectPress = useCallback(
        (objectId: string) => {
            onObjectPress?.(objectId);
        },
        [onObjectPress]
    );

    const handleBackgroundPress = useCallback(
        (event: GestureResponderEvent) => {
            const { locationX, locationY } = event.nativeEvent;
            const world = camera.viewportToWorld({ x: locationX, y: locationY });
            const cell = screenToNearestGrid(world, projection);

            if (cell.x < 0 || cell.y < 0 || cell.x >= layout.width || cell.y >= layout.height) return;

            const occupant = findOccupantAt(cell, occupancy.length ? occupants : []);
            if (occupant) {
                onObjectPress?.(occupant.id);
                return;
            }

            onGridPress?.(cell);
        },
        [camera, layout.height, layout.width, occupants, occupancy.length, onGridPress, onObjectPress, projection]
    );

    return (
        <View style={styles.root}>
            <View
                style={styles.viewport}
                onLayout={handleLayout}
                {...responder.panHandlers}
                onStartShouldSetResponder={() => false}
                onResponderRelease={handleBackgroundPress}
            >
                {consistency.ok ? null : (
                    <Text style={styles.warning}>
                        {'Grade inconsistente (' + consistency.code + '): ' + consistency.message}
                    </Text>
                )}

                <View style={styles.layer} pointerEvents="box-none">
                    {islandStage
                        ? (() => {
                              const rect = stageRect(islandStage, zoom, stageOrigin);

                              return (
                                  <View style={[styles.stage, rect]} pointerEvents="box-none">
                                      {islandLayers.map(layer => {
                                          const descriptor = spriteRegistry.get(layer.spriteKey);
                                          const frame = loader.resolveFrame(
                                              layer.spriteKey,
                                              loader.layerFrame(layer.spriteKey, islandFrameIndex)
                                          );

                                          if (!frame.ok) return null;

                                          return (
                                              <Image
                                                  key={layer.id}
                                                  source={{ uri: frame.sprite.uri }}
                                                  style={[
                                                      styles.stageLayer,
                                                      layerRect(
                                                          descriptor?.placement ?? { x: 0, y: 0 },
                                                          islandStage,
                                                          zoom,
                                                          stageOrigin
                                                      )
                                                  ]}
                                                  resizeMode="stretch"
                                              />
                                          );
                                      })}
                                  </View>
                              );
                          })()
                        : null}

                    {islandStage && maskKey && maskVisible
                        ? (() => {
                              const frame = loader.resolveFrame(
                                  maskKey,
                                  loader.layerFrame(maskKey, islandFrameIndex)
                              );

                              if (!frame.ok) return null;

                              const rect = stageRect(islandStage, zoom, stageOrigin);

                              if (blockedCells.length === 0) {
                                  return (
                                      <Image
                                          source={{ uri: frame.sprite.uri }}
                                          style={[styles.stageLayer, rect]}
                                          resizeMode="stretch"
                                          pointerEvents="none"
                                      />
                                  );
                              }

                              const index = maskCellIndex ?? new Map();

                              return blockedCells.map(cell => {
                                  const cellRect = maskRectFor(cell, islandStage, layout, index);
                                  if (!cellRect) return null;

                                  return (
                                      <View
                                          key={'mask:' + cell.x + ':' + cell.y}
                                          style={[
                                              styles.maskWindow,
                                              {
                                                  left: rect.left + cellRect.left * zoom,
                                                  top: rect.top + cellRect.top * zoom,
                                                  width: cellRect.width * zoom,
                                                  height: cellRect.height * zoom
                                              }
                                          ]}
                                          pointerEvents="none"
                                      >
                                          <Image
                                              source={{ uri: frame.sprite.uri }}
                                              style={{
                                                  position: 'absolute',
                                                  left: -cellRect.left * zoom,
                                                  top: -cellRect.top * zoom,
                                                  width: rect.width,
                                                  height: rect.height
                                              }}
                                              resizeMode="stretch"
                                          />
                                      </View>
                                  );
                              });
                          })()
                        : null}

                    {ordered.map(object => {
                        const descriptor = spriteRegistry.get(object.spriteKey);
                        const anchor = descriptor?.anchor ?? { x: 0.5, y: 1 };
                        const footprint: GridFootprint = object.footprint;
                        const scale = OBJECT_STYLE_BY_KIND[object.kind] ?? 1;

                        const world = gridToScreen(
                            {
                                x: object.position.x + (footprint.width - 1) / 2,
                                y: object.position.y + (footprint.height - 1) / 2,
                                rotation: object.position.rotation
                            },
                            projection
                        );
                        const screen = camera.worldToViewport(world);

                        const frame = loader.resolveFrame(object.spriteKey, 0);
                        const size = frame.ok
                            ? { width: frame.sprite.width * zoom * scale, height: frame.sprite.height * zoom * scale }
                            : { width: 48 * zoom * scale, height: 48 * zoom * scale };

                        const frameIndex = loader.frameForTime(object.spriteKey, elapsed);

                        return (
                            <SceneSprite
                                key={object.id}
                                objectId={object.id}
                                spriteKey={object.spriteKey}
                                label={object.label}
                                frameIndex={frameIndex}
                                left={screen.x - size.width * anchor.x}
                                top={screen.y - size.height * anchor.y}
                                width={size.width}
                                height={size.height}
                                selected={object.id === selectedObjectId}
                                loader={loader}
                                onPress={handleObjectPress}
                            />
                        );
                    })}
                </View>
            </View>

            <View style={styles.controls}>
                <Text style={styles.zoomLabel} onPress={() => applyZoom(camera.zoom * 1.2)}>
                    +
                </Text>
                <Text style={styles.zoomLabel} onPress={() => applyZoom(camera.zoom / 1.2)}>
                    -
                </Text>
            </View>
        </View>
    );
}

function touchDistance(event: GestureResponderEvent): number {
    const touches = event.nativeEvent.touches;
    if (touches.length < 2) return 1;

    const dx = touches[0].pageX - touches[1].pageX;
    const dy = touches[0].pageY - touches[1].pageY;

    return Math.max(1, Math.sqrt(dx * dx + dy * dy));
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    viewport: { flex: 1, overflow: 'hidden' },
    layer: { ...StyleSheet.absoluteFillObject },
    object: { position: 'absolute' },
    stage: { position: 'absolute' },
    stageLayer: { position: 'absolute' },
    maskWindow: { position: 'absolute', overflow: 'hidden' },
    placeholder: {
        ...StyleSheet.absoluteFillObject,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: 'rgba(255,255,255,0.55)',
        borderRadius: 4,
        justifyContent: 'flex-end',
        padding: 2
    },
    placeholderLabel: { color: '#fff', fontSize: 9 },
    selected: { borderColor: '#ffd24a', borderWidth: 2, borderStyle: 'solid' },
    warning: { color: '#ffb4a2', fontSize: 11, padding: 4 },
    controls: { position: 'absolute', right: 8, bottom: 8, flexDirection: 'column', gap: 4 },
    zoomLabel: {
        width: 32,
        height: 32,
        lineHeight: 32,
        textAlign: 'center',
        fontSize: 18,
        color: '#fff',
        backgroundColor: 'rgba(0,0,0,0.45)',
        borderRadius: 16,
        overflow: 'hidden'
    }
});

export default IslandScene;
`;

const ISLAND_VIEW = header('Adaptador WorldResponse -> IslandScene, com máscara por lote.') + `import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
    ASGARD_BASE_KEY,
    ASGARD_MASK_KEY,
    ASGARD_STAGE,
    bindFrames,
    FRAME_MODULES,
    INITIAL_ASSET_KEYS,
    ISLAND_LAYERS,
    MASK_CELL_INDEX,
    registerInitialAssets
} from './assets-pack';
import {
    toBuildingObject,
    toDragonObjects,
    type RawDragonLike,
    type RawPlaceableLike,
    type SceneObject
} from './island-adapters';
import type { GridPosition, IslandGridConfig } from './island-grid';
import { validateOccupantSet } from './island-grid';
import { islandOrigin, type IslandProjectionConfig } from './island-projection';
import { IslandScene } from './island-scene';
import { spriteRegistry } from './sprite-registry';

export const TILE_WIDTH = 64;
export const TILE_HEIGHT = 32;

export interface RawWorldLike {
    readonly world_key?: string;
    readonly config?: { readonly layout?: unknown } | null;
    readonly island?: { readonly layout_json?: unknown } | null;
    readonly buildings?: readonly RawPlaceableLike[] | null;
    readonly habitats?: readonly RawPlaceableLike[] | null;
    readonly dragons?: readonly RawDragonLike[] | null;
}

export interface IslandViewProps {
    readonly world: RawWorldLike | null;
    readonly blockedCells?: readonly { readonly x: number; readonly y: number }[];
    readonly maskVisible?: boolean;
    readonly selectedObjectId?: string | null;
    readonly onObjectPress?: (objectId: string) => void;
    readonly onGridPress?: (cell: { readonly x: number; readonly y: number }) => void;
}

let assetsRegistered = false;

function ensureAssets(): void {
    if (assetsRegistered) return;

    registerInitialAssets(spriteRegistry);
    bindFrames(spriteRegistry, FRAME_MODULES);
    assetsRegistered = true;
}

function readLayout(raw: unknown): IslandGridConfig | null {
    if (!raw || typeof raw !== 'object') return null;

    const candidate = raw as { width?: unknown; height?: unknown };

    if (typeof candidate.width !== 'number' || typeof candidate.height !== 'number') return null;
    if (!Number.isSafeInteger(candidate.width) || !Number.isSafeInteger(candidate.height)) return null;
    if (candidate.width <= 0 || candidate.height <= 0) return null;

    return { width: candidate.width, height: candidate.height };
}

export function resolveLayout(world: RawWorldLike | null): IslandGridConfig | null {
    return readLayout(world?.config?.layout) ?? readLayout(world?.island?.layout_json);
}

export function buildProjection(layout: IslandGridConfig): IslandProjectionConfig {
    const origin = islandOrigin(layout, TILE_WIDTH, TILE_HEIGHT);

    return { tileWidth: TILE_WIDTH, tileHeight: TILE_HEIGHT, originX: origin.x, originY: origin.y };
}

export function IslandView({
    world,
    blockedCells,
    maskVisible,
    selectedObjectId,
    onObjectPress,
    onGridPress
}: IslandViewProps) {
    const [internalSelection, setInternalSelection] = useState<string | null>(null);

    ensureAssets();

    const layout = useMemo(() => resolveLayout(world), [world]);
    const projection = useMemo(() => (layout ? buildProjection(layout) : null), [layout]);

    const habitats = useMemo<readonly SceneObject[]>(() => {
        if (!world?.habitats) return Object.freeze([]);

        return Object.freeze(
            world.habitats
                .map(toBuildingObject)
                .filter((object): object is SceneObject => object !== null && !object.unplaced)
        );
    }, [world?.habitats]);

    const buildings = useMemo<readonly SceneObject[]>(() => {
        if (!world?.buildings) return Object.freeze([]);

        return Object.freeze(
            world.buildings
                .map(toBuildingObject)
                .filter((object): object is SceneObject => object !== null && !object.unplaced)
        );
    }, [world?.buildings]);

    const dragons = useMemo<readonly SceneObject[]>(() => {
        if (!world?.dragons || !world.habitats) return Object.freeze([]);

        const habitatPositions = new Map<string, GridPosition>();

        for (const habitat of world.habitats) {
            const object = toBuildingObject(habitat);
            if (!object || object.unplaced) continue;

            const rawId = typeof habitat.id === 'number' ? String(habitat.id) : null;
            if (rawId) habitatPositions.set(rawId, object.position);
        }

        return Object.freeze(toDragonObjects(world.dragons, habitatPositions));
    }, [world?.dragons, world?.habitats]);

    const islandLayers = useMemo<readonly SceneObject[]>(() => {
        if (!layout) return Object.freeze([]);

        return Object.freeze(
            ISLAND_LAYERS.map(layer => ({
                id: 'island:' + layer.key,
                kind: 'island' as const,
                spriteKey: layer.key,
                label: 'Asgard',
                position: { x: 0, y: 0, rotation: 0 as const },
                footprint: layout,
                sortOffset: layer.sortOffset,
                unplaced: false
            }))
        );
    }, [layout]);

    const handleSelect = useCallback(
        (objectId: string) => {
            setInternalSelection(objectId);
            onObjectPress?.(objectId);
        },
        [onObjectPress]
    );

    const unplacedCount = useMemo(() => {
        const total = (world?.buildings?.length ?? 0) + (world?.habitats?.length ?? 0);

        return total - buildings.length - habitats.length;
    }, [buildings.length, habitats.length, world?.buildings, world?.habitats]);

    if (!layout || !projection) {
        return (
            <View style={styles.notice}>
                <Text style={styles.noticeTitle}>Layout da ilha não configurado</Text>
                <Text style={styles.noticeBody}>
                    O mundo não traz config.layout nem island.layout_json utilizáveis.
                </Text>
            </View>
        );
    }

    const consistency = validateOccupantSet(layout, [
        ...buildings.map(object => ({ id: object.id, position: object.position, footprint: object.footprint })),
        ...habitats.map(object => ({ id: object.id, position: object.position, footprint: object.footprint }))
    ]);

    return (
        <View style={styles.root}>
            <IslandScene
                layout={layout}
                projection={projection}
                islandLayers={islandLayers}
                islandStage={ASGARD_STAGE}
                islandBaseKey={ASGARD_BASE_KEY}
                maskKey={ASGARD_MASK_KEY}
                maskCellIndex={MASK_CELL_INDEX}
                maskVisible={maskVisible}
                blockedCells={blockedCells}
                buildings={buildings}
                habitats={habitats}
                dragons={dragons}
                selectedObjectId={selectedObjectId ?? internalSelection}
                onObjectPress={handleSelect}
                onGridPress={onGridPress}
            />

            {consistency.ok ? null : (
                <Text style={styles.warning}>
                    {'Posições inconsistentes (' + consistency.code + '): ' + consistency.message}
                </Text>
            )}

            {unplacedCount > 0 ? (
                <Text style={styles.warning}>
                    {unplacedCount + ' objeto(s) sem coordenada válida e fora da cena.'}
                </Text>
            ) : null}
        </View>
    );
}

export function habitatSpriteKey(raw: RawPlaceableLike): string {
    const spriteKey = raw.config?.spriteKey;

    if (typeof spriteKey === 'string' && spriteKey.length > 0) return spriteKey;
    if (raw.building_key === 'breeding_nest') return INITIAL_ASSET_KEYS.breedingNest;

    return 'habitat.' + String(raw.building_key ?? 'unknown');
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    notice: { flex: 1, justifyContent: 'center', padding: 24, gap: 8 },
    noticeTitle: { color: '#fff', fontSize: 15, fontWeight: '600' },
    noticeBody: { color: '#c9c9c9', fontSize: 12, lineHeight: 18 },
    warning: { color: '#ffb4a2', fontSize: 11, paddingHorizontal: 6, paddingTop: 4 }
});

export default IslandView;
`;

const TEST_STAGE = header('Testes de palco e máscara.') + `import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
    buildMaskIndex,
    cellRectInStage,
    layerRect,
    maskRectFor,
    stageRect,
    assertStage
} from '../src/components/game/island/island-stage.ts';

const STAGE = { width: 811, height: 633 };
const ORIGIN = { x: 100, y: 50 };

describe('palco', () => {
    it('usa exatamente 811x633 na escala 1', () => {
        assert.deepEqual(stageRect(STAGE, 1, ORIGIN), { left: 100, top: 50, width: 811, height: 633 });
    });

    it('escala com o zoom mantendo a origem', () => {
        const rect = stageRect(STAGE, 2, ORIGIN);

        assert.equal(rect.width, 1622);
        assert.equal(rect.height, 1266);
        assert.equal(rect.left, 100);
    });

    it('aplica a translação da camada já escalada', () => {
        const rect = layerRect({ x: 12, y: -8 }, STAGE, 2, ORIGIN);

        assert.equal(rect.left, 124);
        assert.equal(rect.top, 34);
    });

    it('recusa palco inválido', () => {
        assert.throws(() => assertStage({ width: 0, height: 10 }));
        assert.throws(() => assertStage({ width: 10, height: 1.5 }));
    });

    it('preserva a proporção 811:633', () => {
        for (const zoom of [0.5, 1, 1.75, 3]) {
            const rect = stageRect(STAGE, zoom, ORIGIN);
            assert.ok(Math.abs(rect.width / rect.height - 811 / 633) < 1e-9);
        }
    });
});

describe('recorte da máscara', () => {
    it('recorta a célula na posição linear quando não há tabela', () => {
        const rect = cellRectInStage({ x: 3, y: 2 }, STAGE, { width: 10, height: 10 });

        assert.equal(rect.width, 81.1);
        assert.ok(Math.abs(rect.left - 243.3) < 1e-9);
    });

    it('usa o quadrado exato do SWF quando existe', () => {
        const index = buildMaskIndex([{ x: 2, y: 1, left: 300, top: 100, width: 40, height: 40 }]);

        assert.deepEqual(maskRectFor({ x: 2, y: 1 }, STAGE, { width: 10, height: 10 }, index), {
            left: 300,
            top: 100,
            width: 40,
            height: 40
        });
    });

    it('não inventa posição para célula ausente com tabela preenchida', () => {
        const index = buildMaskIndex([{ x: 0, y: 0, left: 0, top: 0, width: 40, height: 40 }]);

        assert.equal(maskRectFor({ x: 9, y: 9 }, STAGE, { width: 10, height: 10 }, index), null);
    });

    it('cai no linear apenas com índice vazio', () => {
        const rect = maskRectFor({ x: 1, y: 1 }, STAGE, { width: 10, height: 10 }, new Map());

        assert.equal(rect.width, 81.1);
    });

    it('descarta quadrado com dimensão inválida', () => {
        const index = buildMaskIndex([
            { x: 0, y: 0, left: 0, top: 0, width: 0, height: 40 },
            { x: 1, y: 0, left: 0, top: 0, width: 40, height: 40 }
        ]);

        assert.equal(index.size, 1);
        assert.equal(maskRectFor({ x: 0, y: 0 }, STAGE, { width: 10, height: 10 }, index), null);
    });
});
`;

const TEST_LOADER = header('Testes do carregador de sprites.') + `import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { SpriteRegistry } from '../src/components/game/island/sprite-registry.ts';
import { createSpriteLoader } from '../src/components/game/island/sprite-loader.ts';

const registry = new SpriteRegistry();
registry.register({ key: 'ok', kind: 'dragon', frames: [7, 8], frameDurationMs: 100 });
registry.register({ key: 'vazio', kind: 'dragon' });

const loader = createSpriteLoader(registry, moduleId =>
    moduleId === 7 || moduleId === 8 ? { uri: 'asset://' + moduleId, width: 64, height: 64 } : null
);

describe('carregador', () => {
    it('resolve o quadro pedido', () => {
        const result = loader.resolveFrame('ok', 1);

        assert.equal(result.ok, true);
        assert.equal(result.sprite.uri, 'asset://8');
    });

    it('dá a volta no índice de quadro', () => {
        assert.equal(loader.resolveFrame('ok', 5).frameIndex, 1);
        assert.equal(loader.resolveFrame('ok', -1).frameIndex, 1);
    });

    it('reporta sprite ausente e quadro ausente', () => {
        assert.equal(loader.resolveFrame('nada', 0).reason, 'SPRITE_UNREGISTERED');
        assert.equal(loader.resolveFrame('vazio', 0).reason, 'FRAME_MISSING');
    });

    it('reporta módulo não resolvível', () => {
        const quebrado = new SpriteRegistry();
        quebrado.register({ key: 'x', kind: 'building', frames: [99] });

        assert.equal(createSpriteLoader(quebrado, () => null).resolveFrame('x', 0).reason, 'UNRESOLVABLE_MODULE');
    });

    it('calcula quadro por tempo', () => {
        assert.equal(loader.frameForTime('ok', 0), 0);
        assert.equal(loader.frameForTime('ok', 150), 1);
        assert.equal(loader.frameForTime('ok', 250), 0);
    });

    it('deriva quadro de camada por módulo do índice mestre', () => {
        assert.equal(loader.layerFrame('ok', 0), 0);
        assert.equal(loader.layerFrame('ok', 3), 1);
        assert.equal(loader.layerFrame('vazio', 42), 0);
    });
});
`;

/* ------------------------------------------------------------------ */
/* Execução                                                            */
/* ------------------------------------------------------------------ */

function run() {
    console.log('Dragon One — instalação do palco e da máscara');
    console.log('Raiz: ' + ROOT + '\n');

    if (!ensureDir(ISLAND_DIR)) {
        console.error('Diretório da ilha indisponível. Abortado.');
        process.exit(1);
    }

    ensureDir(TEST_DIR);
    checkAssets();

    writeFile('client/src/components/game/island/sprite-registry.ts', SPRITE_REGISTRY);
    writeFile('client/src/components/game/island/sprite-loader.ts', SPRITE_LOADER);
    writeFile('client/src/components/game/island/island-stage.ts', ISLAND_STAGE);
    writeFile('client/src/components/game/island/island-depth.ts', ISLAND_DEPTH);
    writeFile('client/src/components/game/island/island-camera.ts', ISLAND_CAMERA);
    writeFile('client/src/components/game/island/island-adapters.ts', ISLAND_ADAPTERS);
    writeFile(
        'client/src/components/game/island/assets-pack.ts',
        ASSETS_PACK.replace('__FRAME_MODULES__', buildFrameModules())
    );
    writeFile('client/src/components/game/island/island-scene.tsx', ISLAND_SCENE);
    writeFile('client/src/components/game/island/island-view.tsx', ISLAND_VIEW);
    writeFile('client/test/island-stage.test.mjs', TEST_STAGE);
    writeFile('client/test/sprite-loader.test.mjs', TEST_LOADER);

    const line = (label, items) => {
        console.log('\n' + label + ' (' + items.length + ')');

        if (items.length === 0) {
            console.log('  —');
            return;
        }

        for (const item of items) console.log('  ' + item);
    };

    line('CRIADOS', created);
    line('MODIFICADOS', modified);
    line('IGNORADOS', skipped);
    line('AVISOS', warnings);
    line('FALHAS', failures);

    console.log('\nPróximos passos:');
    console.log('  1. npx tsc --noEmit');
    console.log('  2. node --test client/test/island-stage.test.mjs client/test/sprite-loader.test.mjs');
    console.log('  3. ligar IslandView no island.tsx (a tela antiga não é tocada por este script)');

    process.exit(failures.length > 0 ? 1 : 0);
}

run();