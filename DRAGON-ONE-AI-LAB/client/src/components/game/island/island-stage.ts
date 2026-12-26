/**
 * Geometria do palco fixo e recorte da máscara por célula.
 *
 * @dragon-one:mask-system
 * Gerado por tools/setup-mask-system.mjs — não editar o cabeçalho.
 */

export interface StageSize {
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
