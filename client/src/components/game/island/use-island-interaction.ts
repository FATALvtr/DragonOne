/**
 * use-island-interaction.ts — cola entre a lógica pura (`island-interaction.ts`) e o React Native.
 *
 * Dois hooks:
 *  - `useIslandGestures`: usado POR DENTRO da `IslandScene`. Devolve as props do sistema de
 *    responder (toque, arrasto, pinça) para o `View` raiz da cena. Não guarda câmera nem seleção:
 *    só lê as props atuais e chama os callbacks.
 *  - `useIslandInteraction`: usado PELA TELA. Guarda câmera e seleção e entrega `sceneProps`
 *    prontas para espalhar em `<IslandScene />`, mais ações de zoom para botões.
 *
 * O responder do React Native (e da React Native Web) é usado em vez de uma biblioteca de gestos
 * para não adicionar dependência e para funcionar igual no Android e na Web (mouse = um dedo).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GestureResponderEvent } from 'react-native';

import type { GridCoordinate, IslandGridConfig } from './island-grid.ts';
import {
  applyTapToSelection,
  cancelGesture,
  createGestureState,
  DEFAULT_INTERACTION_CONFIG,
  resolveTap,
  toTouchPoints,
  updateGesture,
  type GestureState,
  type InteractionConfig,
  type RawTouch,
  type SceneSelection,
  type TapEvent,
  type TouchPoint,
} from './island-interaction.ts';
import {
  zoomIn as zoomCameraIn,
  zoomOut as zoomCameraOut,
  type IslandCamera,
  type IslandProjectionConfig,
  type ViewportSize,
  type WorldRect,
} from './island-projection.ts';
import type { SceneObject, SceneObjectKind, SceneRenderable } from './island-scene-model.ts';

// ---------------------------------------------------------------------------
// useIslandGestures (uso interno da cena)
// ---------------------------------------------------------------------------

export type IslandGesturesOptions = {
  enabled: boolean;
  /** Câmera que está na tela. */
  camera: IslandCamera;
  viewport: ViewportSize | null;
  projection: IslandProjectionConfig;
  layout: IslandGridConfig | null;
  /** Do fundo para o primeiro plano. */
  renderables: readonly SceneRenderable[];
  /** Limites da ilha em espaço de mundo; `null` desliga o limite do arrasto. */
  bounds: WorldRect | null;
  boundsPadding: number;
  /** Seleção atual (controlada pela tela). */
  selection: SceneSelection | null;
  selectableKinds?: readonly SceneObjectKind[];
  clearSelectionOnEmptyTap: boolean;
  /** Se `true`, um pai (ex.: ScrollView) não consegue roubar o gesto no meio do arrasto. */
  captureGestures: boolean;
  config?: Partial<InteractionConfig>;
  onCameraChange?: (camera: IslandCamera) => void;
  onSelectionChange?: (selection: SceneSelection | null) => void;
  onObjectPress?: (object: SceneObject) => void;
  onGridPress?: (cell: GridCoordinate) => void;
};

export type IslandResponderProps = {
  onStartShouldSetResponder: () => boolean;
  onResponderGrant: (event: GestureResponderEvent) => void;
  onResponderStart: (event: GestureResponderEvent) => void;
  onResponderMove: (event: GestureResponderEvent) => void;
  onResponderEnd: (event: GestureResponderEvent) => void;
  onResponderRelease: (event: GestureResponderEvent) => void;
  onResponderTerminate: () => void;
  onResponderTerminationRequest: () => boolean;
};

function eventTime(event: GestureResponderEvent): number {
  const stamp = event.nativeEvent.timestamp;
  return typeof stamp === 'number' && Number.isFinite(stamp) ? stamp : Date.now();
}

export function useIslandGestures(options: IslandGesturesOptions): IslandResponderProps {
  const latest = useRef(options);
  const gesture = useRef<GestureState>(createGestureState());
  // Câmera "viva": inclui o que já foi emitido mas ainda não voltou pelas props (vários eventos
  // de movimento podem chegar antes da próxima renderização).
  const liveCamera = useRef(options.camera);

  useEffect(() => {
    latest.current = options;
    liveCamera.current = options.camera;
  });

  const handleTap = useCallback((tap: TapEvent) => {
    const current = latest.current;
    if (!current.viewport || !current.layout) return;
    const resolution = resolveTap(tap, {
      camera: liveCamera.current,
      viewport: current.viewport,
      projection: current.projection,
      layout: current.layout,
      renderables: current.renderables,
      selectableKinds: current.selectableKinds,
    });

    if (resolution.type === 'object') current.onObjectPress?.(resolution.object);
    if (resolution.type === 'cell') current.onGridPress?.(resolution.cell);

    const change = applyTapToSelection(current.selection, resolution, {
      clearOnEmptyTap: current.clearSelectionOnEmptyTap,
    });
    if (change.changed) current.onSelectionChange?.(change.selection);
  }, []);

  const process = useCallback(
    (touches: readonly TouchPoint[], time: number) => {
      const current = latest.current;
      const { viewport } = current;
      if (!current.enabled || !viewport || !(viewport.width > 0) || !(viewport.height > 0) || !current.layout) {
        return;
      }
      const result = updateGesture(gesture.current, touches, time, {
        camera: liveCamera.current,
        viewport,
        bounds: current.bounds,
        boundsPadding: current.boundsPadding,
        config: { ...DEFAULT_INTERACTION_CONFIG, ...current.config },
      });
      gesture.current = result.state;
      if (result.camera !== liveCamera.current) {
        liveCamera.current = result.camera;
        current.onCameraChange?.(result.camera);
      }
      if (result.tap) handleTap(result.tap);
    },
    [handleTap],
  );

  return useMemo<IslandResponderProps>(() => {
    const snapshot = (event: GestureResponderEvent) => {
      process(toTouchPoints(event.nativeEvent.touches as unknown as readonly RawTouch[]), eventTime(event));
    };
    return {
      onStartShouldSetResponder: () => latest.current.enabled,
      onResponderGrant: snapshot,
      onResponderStart: snapshot,
      onResponderMove: snapshot,
      onResponderEnd: snapshot,
      // No release todos os dedos já saíram, qualquer que seja o conteúdo de `touches`.
      onResponderRelease: (event) => process([], eventTime(event)),
      onResponderTerminate: () => {
        gesture.current = cancelGesture(gesture.current);
      },
      onResponderTerminationRequest: () => !latest.current.captureGestures,
    };
  }, [process]);
}

// ---------------------------------------------------------------------------
// useIslandInteraction (uso na tela)
// ---------------------------------------------------------------------------

export type IslandSceneControlProps = {
  camera: IslandCamera;
  selectedObjectId: string | null;
  onCameraChange: (camera: IslandCamera) => void;
  onSelectionChange: (selection: SceneSelection | null) => void;
};

export type IslandInteraction = {
  camera: IslandCamera;
  /** Seleção completa (id da cena, tipo e id do backend). `null` = nada selecionado. */
  selection: SceneSelection | null;
  selectedObjectId: string | null;
  setCamera: (camera: IslandCamera) => void;
  select: (selection: SceneSelection | null) => void;
  clearSelection: () => void;
  /** Zoom pelo centro do viewport, para botões + e −. */
  zoomIn: () => void;
  zoomOut: () => void;
  /** Espalhe em `<IslandScene {...interaction.sceneProps} />`. */
  sceneProps: IslandSceneControlProps;
};

export function useIslandInteraction(initialCamera: IslandCamera): IslandInteraction {
  const [camera, setCamera] = useState<IslandCamera>(initialCamera);
  const [selection, setSelection] = useState<SceneSelection | null>(null);

  const clearSelection = useCallback(() => setSelection(null), []);
  const zoomIn = useCallback(() => setCamera((current) => zoomCameraIn(current)), []);
  const zoomOut = useCallback(() => setCamera((current) => zoomCameraOut(current)), []);

  const selectedObjectId = selection?.id ?? null;
  const sceneProps = useMemo<IslandSceneControlProps>(
    () => ({ camera, selectedObjectId, onCameraChange: setCamera, onSelectionChange: setSelection }),
    [camera, selectedObjectId],
  );

  return {
    camera,
    selection,
    selectedObjectId,
    setCamera,
    select: setSelection,
    clearSelection,
    zoomIn,
    zoomOut,
    sceneProps,
  };
}
