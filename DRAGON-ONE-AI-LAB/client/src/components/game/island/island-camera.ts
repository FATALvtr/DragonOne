/**
 * Câmera de viewport: escala e translação sobre coordenadas de mundo.
 *
 * @dragon-one:mask-system
 * Gerado por tools/setup-mask-system.mjs — não editar o cabeçalho.
 */

import type { ScreenPoint } from './island-projection';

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
