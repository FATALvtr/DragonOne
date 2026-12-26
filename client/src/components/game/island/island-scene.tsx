/**
 * island-scene.tsx — cena isométrica interativa (Expo / React Native / React Native Web).
 *
 * Responsabilidades (somente renderização e ligação de props):
 *  - projetar os objetos lógicos com `gridToScreen`, aplicar a câmera (centro + zoom) e ordenar por
 *    profundidade;
 *  - desenhar sprites fornecidos por um `SpriteResolver` injetado (o registro real de sprites);
 *  - desenhar o marcador de seleção, cuja geometria vem de `getFootprintMarker`;
 *  - ligar o sistema de responder aos gestos (`useIslandGestures`). TODA a lógica de toque, arrasto,
 *    pinça e seleção está em `island-interaction.ts` (puro e testado).
 *
 * O que NÃO faz:
 *  - não possui sprites: sem sprite o objeto não é desenhado (só a área lógica, com `showFootprints`);
 *  - não guarda câmera nem seleção: ambas são props controladas pela tela (veja
 *    `useIslandInteraction`), e a posição lógica nunca é alterada;
 *  - não decide regras de jogo: o backend continua sendo a autoridade.
 *
 * Gestos: um dedo toca (seleciona) ou arrasta (pan); dois dedos fazem pinça (zoom ancorado no ponto
 * entre os dedos) e arrasto ao mesmo tempo. Com mouse na Web vale um dedo.
 */

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { isValidGridConfig, type GridCoordinate, type GridFootprint, type IslandGridConfig } from './island-grid.ts';
import {
  DEFAULT_INTERACTION_CONFIG,
  getFootprintMarker,
  reconcileSelection,
  type InteractionConfig,
  type SceneSelection,
} from './island-interaction.ts';
import {
  clampCameraToBounds,
  getIslandWorldBounds,
  isValidCamera,
  validateProjectionConfig,
  worldToViewport,
  type GridPlacement,
  type IslandCamera,
  type IslandProjectionConfig,
  type ViewportSize,
} from './island-projection.ts';
import {
  buildRenderables,
  type BuildRenderablesResult,
  type SceneBuilding,
  type SceneDiagnostic,
  type SceneDragon,
  type SceneHabitat,
  type SceneObject,
  type SceneObjectKind,
  type SceneSprite,
  type SpriteResolver,
} from './island-scene-model.ts';
import { useIslandGestures } from './use-island-interaction.ts';

export * from './island-scene-model.ts';
export type { SceneSelection } from './island-interaction.ts';

/** Margem para não descartar sprites que acabam de entrar na tela. */
const CULL_MARGIN_PX = 64;

const SELECTION_COLOR = 'rgba(255, 214, 0, 0.38)';
const FOOTPRINT_COLOR = 'rgba(255, 255, 255, 0.14)';
const ISLAND_BOUNDS_COLOR = 'rgba(0, 0, 0, 0.10)';

const EMPTY_RESULT: BuildRenderablesResult = { renderables: [], diagnostics: [] };

export type IslandSceneProps = {
  /** `null` quando o mundo não tem `world.config.layout`; a cena mostra um aviso explícito. */
  layout: IslandGridConfig | null;
  projection: IslandProjectionConfig;
  buildings: readonly SceneBuilding[];
  habitats: readonly SceneHabitat[];
  dragons: readonly SceneDragon[];
  /** Seleção controlada pela tela. `null` = nada selecionado. */
  selectedObjectId: string | null;
  /** Câmera controlada pela tela. */
  camera: IslandCamera;
  /** Registro de sprites. Mantenha a referência estável (useCallback/useMemo). */
  resolveSprite: SpriteResolver;

  /** Chamado a cada mudança de câmera causada por arrasto ou pinça. */
  onCameraChange?: (camera: IslandCamera) => void;
  /**
   * Chamado quando a seleção deve mudar: toque em objeto selecionável, toque em célula vazia
   * (limpa) ou o objeto selecionado deixou de existir na cena (limpa). Traz tipo e id do backend.
   */
  onSelectionChange?: (selection: SceneSelection | null) => void;
  /** Todo toque válido em objeto, mesmo quando a seleção não muda. */
  onObjectPress?: (object: SceneObject) => void;
  /** Célula (inteira, dentro do layout) tocada fora de qualquer objeto. */
  onGridPress?: (cell: GridCoordinate) => void;

  /** Liga toque/arrasto/pinça. Padrão: `true`. */
  gesturesEnabled?: boolean;
  /** Tipos que podem ser selecionados. Padrão: dragão, habitat e edifício. */
  selectableKinds?: readonly SceneObjectKind[];
  /** Tocar em célula vazia ou no mar limpa a seleção. Padrão: `true`. */
  clearSelectionOnEmptyTap?: boolean;
  /** Impede que um pai (ScrollView) roube o gesto durante o arrasto. Padrão: `true`. */
  captureGestures?: boolean;
  interactionConfig?: Partial<InteractionConfig>;

  /** Tamanho inicial do viewport (primeiro quadro, testes, SSR). O `onLayout` real o substitui. */
  viewport?: ViewportSize;
  /** Folga, em pixels de mundo, além da ilha, para o limite da câmera. Padrão 0. */
  boundsPadding?: number;
  /** Desenha as áreas lógicas (e o contorno da ilha) — útil enquanto faltam sprites. */
  showFootprints?: boolean;
  /** Chamado quando a lista de diagnósticos muda. Mantenha a referência estável. */
  onDiagnostics?: (diagnostics: readonly SceneDiagnostic[]) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

// ---------------------------------------------------------------------------
// Peças pequenas
// ---------------------------------------------------------------------------

type DiamondProps = {
  position: GridPlacement;
  footprint: GridFootprint;
  projection: IslandProjectionConfig;
  camera: IslandCamera;
  viewport: ViewportSize;
  color: string;
};

/**
 * Desenha a área ocupada na grade (marcador de seleção, áreas lógicas, contorno da ilha). A
 * geometria vem pronta de `getFootprintMarker`; aqui só vira estilo. Usa rotate → skewX → scale
 * porque `matrix` não é portável para a Web.
 */
const FootprintDiamond = memo(function FootprintDiamond(props: DiamondProps) {
  const { position, footprint, projection, camera, viewport, color } = props;
  const marker = getFootprintMarker(position, footprint, projection, camera, viewport);
  if (!marker) return null;

  return (
    <View
      style={{
        position: 'absolute',
        left: marker.left,
        top: marker.top,
        width: marker.size,
        height: marker.size,
        backgroundColor: color,
        transformOrigin: 'top left',
        transform: [
          { rotate: `${marker.rotation}rad` },
          { skewX: `${marker.skewX}rad` },
          { scaleX: marker.scaleX },
          { scaleY: marker.scaleY },
        ],
      }}
    />
  );
});

type SpriteImageProps = {
  sprite: SceneSprite;
  left: number;
  top: number;
  width: number;
  height: number;
};

const SpriteImage = memo(function SpriteImage({ sprite, left, top, width, height }: SpriteImageProps) {
  return (
    <Image
      source={sprite.source}
      style={{ position: 'absolute', left, top, width, height }}
      resizeMode="stretch"
      accessibilityIgnoresInvertColors
    />
  );
});

function SceneNotice({
  message,
  style,
  testID,
}: {
  message: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  return (
    <View style={[styles.container, styles.notice, style]} testID={testID} accessibilityRole="alert">
      <Text style={styles.noticeText}>{message}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Cena
// ---------------------------------------------------------------------------

export function IslandScene(props: IslandSceneProps) {
  const {
    layout,
    projection,
    buildings,
    habitats,
    dragons,
    selectedObjectId,
    camera,
    resolveSprite,
    onCameraChange,
    onSelectionChange,
    onObjectPress,
    onGridPress,
    gesturesEnabled = true,
    selectableKinds,
    clearSelectionOnEmptyTap = true,
    captureGestures = true,
    interactionConfig,
    viewport: initialViewport,
    boundsPadding = 0,
    showFootprints = false,
    onDiagnostics,
    style,
    testID,
  } = props;

  const [measured, setMeasured] = useState<ViewportSize | null>(null);
  const viewport = measured ?? initialViewport ?? null;

  const layoutValid = layout !== null && isValidGridConfig(layout);
  const projectionValid = useMemo(() => validateProjectionConfig(projection).valid, [projection]);
  const cameraValid = isValidCamera(camera);
  const ready = layoutValid && projectionValid && cameraValid;

  const objects = useMemo<SceneObject[]>(
    () => [...buildings, ...habitats, ...dragons],
    [buildings, habitats, dragons],
  );

  const { renderables, diagnostics } = useMemo(() => {
    if (!layoutValid || layout === null || !projectionValid) return EMPTY_RESULT;
    return buildRenderables({ layout, projection, objects, resolveSprite });
  }, [layoutValid, layout, projectionValid, projection, objects, resolveSprite]);

  const onDiagnosticsRef = useRef(onDiagnostics);
  useEffect(() => {
    onDiagnosticsRef.current = onDiagnostics;
  });
  useEffect(() => {
    onDiagnosticsRef.current?.(diagnostics);
  }, [diagnostics]);

  // Limites da ilha no espaço de mundo; o arrasto e o desenho usam o mesmo retângulo.
  const bounds = useMemo(
    () => (layoutValid && layout !== null && projectionValid ? getIslandWorldBounds(layout, projection) : null),
    [layoutValid, layout, projectionValid, projection],
  );

  const effectiveCamera = useMemo(() => {
    if (!ready || bounds === null || viewport === null) return camera;
    return clampCameraToBounds(camera, viewport, bounds, boundsPadding);
  }, [ready, bounds, viewport, camera, boundsPadding]);

  // Sincronização de estado: a seleção só existe enquanto o objeto existe na cena.
  const selection = useMemo(() => reconcileSelection(selectedObjectId, renderables), [selectedObjectId, renderables]);
  const onSelectionChangeRef = useRef(onSelectionChange);
  useEffect(() => {
    onSelectionChangeRef.current = onSelectionChange;
  });
  useEffect(() => {
    if (selectedObjectId !== null && selection === null) onSelectionChangeRef.current?.(null);
  }, [selectedObjectId, selection]);

  const responderProps = useIslandGestures({
    enabled: gesturesEnabled && ready,
    camera: effectiveCamera,
    viewport,
    projection,
    layout: layoutValid ? layout : null,
    renderables,
    bounds,
    boundsPadding,
    selection,
    selectableKinds,
    clearSelectionOnEmptyTap,
    captureGestures,
    config: interactionConfig ?? DEFAULT_INTERACTION_CONFIG,
    onCameraChange,
    onSelectionChange,
    onObjectPress,
    onGridPress,
  });

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setMeasured((previous) =>
      previous && previous.width === width && previous.height === height ? previous : { width, height },
    );
  }, []);

  if (layout === null) {
    return <SceneNotice message="Layout da ilha não configurado." style={style} testID={testID} />;
  }
  if (!layoutValid) {
    return <SceneNotice message="Layout da ilha inválido." style={style} testID={testID} />;
  }
  if (!projectionValid) {
    return <SceneNotice message="Projeção da ilha inválida." style={style} testID={testID} />;
  }
  if (!cameraValid) {
    return <SceneNotice message="Câmera da ilha inválida." style={style} testID={testID} />;
  }

  const hasViewport = viewport !== null && viewport.width > 0 && viewport.height > 0;

  return (
    <View
      style={[styles.container, style]}
      testID={testID}
      onLayout={handleLayout}
      {...responderProps}
    >
      {hasViewport ? (
        <View style={styles.worldLayer}>
          {showFootprints ? (
            <FootprintDiamond
              position={{ x: 0, y: 0, rotation: 0 }}
              footprint={layout}
              projection={projection}
              camera={effectiveCamera}
              viewport={viewport}
              color={ISLAND_BOUNDS_COLOR}
            />
          ) : null}
          {renderables.map((renderable) => {
            const selected = renderable.id === selection?.id;
            const sprite = renderable.sprite;
            const rect = renderable.spriteRect;
            let spriteNode = null;
            if (sprite && rect) {
              const topLeft = worldToViewport({ x: rect.x, y: rect.y }, effectiveCamera, viewport);
              const width = rect.width * effectiveCamera.zoom;
              const height = rect.height * effectiveCamera.zoom;
              const visible =
                topLeft.x < viewport.width + CULL_MARGIN_PX &&
                topLeft.y < viewport.height + CULL_MARGIN_PX &&
                topLeft.x + width > -CULL_MARGIN_PX &&
                topLeft.y + height > -CULL_MARGIN_PX;
              if (visible) {
                spriteNode = (
                  <SpriteImage sprite={sprite} left={topLeft.x} top={topLeft.y} width={width} height={height} />
                );
              }
            }
            return (
              <View key={renderable.id} style={StyleSheet.absoluteFill}>
                {selected || showFootprints ? (
                  <FootprintDiamond
                    position={renderable.position}
                    footprint={renderable.footprint}
                    projection={projection}
                    camera={effectiveCamera}
                    viewport={viewport}
                    color={selected ? SELECTION_COLOR : FOOTPRINT_COLOR}
                  />
                ) : null}
                {spriteNode}
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
  },
  worldLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    pointerEvents: 'none',
  },
  notice: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  noticeText: {
    textAlign: 'center',
  },
});
