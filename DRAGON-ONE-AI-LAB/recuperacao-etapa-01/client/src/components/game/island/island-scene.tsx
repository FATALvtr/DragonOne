/**
 * island-scene.tsx — cena isométrica base (Expo / React Native / React Native Web).
 *
 * Responsabilidades:
 *  - receber objetos lógicos (edifícios, habitats, dragões) já com coordenadas da GRADE;
 *  - projetá-los com `gridToScreen`, aplicar a câmera (centro + zoom) e ordenar por profundidade;
 *  - desenhar sprites fornecidos por um `SpriteResolver` injetado (o registro real de sprites);
 *  - traduzir toques em seleção de objeto ou de célula, via matemática (sem depender de pixels).
 *
 * O que NÃO faz:
 *  - não possui sprites: sem sprite, o objeto não é desenhado (somente a área lógica existe e pode
 *    ser exibida com `showFootprints`); nada de emoji ou desenho substituto;
 *  - não guarda posição: a posição lógica nunca é alterada, o zoom só existe na câmera;
 *  - não decide regras de jogo: o backend continua sendo a autoridade.
 *
 * Gestos: a câmera é controlada pelo pai (props). Pinça, arrastar e botões de zoom devem calcular
 * a próxima câmera com `zoomAt` / `setZoom` / `zoomIn` / `zoomOut` (island-projection.ts) e
 * repassá-la; a cena já aceita isso sem mudanças.
 */

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import {
  getRotatedFootprint,
  isValidGridConfig,
  type GridCoordinate,
  type GridFootprint,
  type IslandGridConfig,
} from './island-grid.ts';
import {
  clampCameraToBounds,
  decomposeAffine,
  getFootprintAffine,
  getIslandWorldBounds,
  gridToScreen,
  isValidCamera,
  pickObjectAt,
  screenToCell,
  validateProjectionConfig,
  viewportToWorld,
  worldToViewport,
  type GridPlacement,
  type IslandCamera,
  type IslandProjectionConfig,
  type ScreenPoint,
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
  type SceneSprite,
  type SpriteResolver,
} from './island-scene-model.ts';

export * from './island-scene-model.ts';

/** Movimento máximo, em pixels, para um toque ainda contar como toque (e não como arrasto). */
const TAP_SLOP_PX = 10;
/** Margem para não descartar sprites que acabam de entrar na tela. */
const CULL_MARGIN_PX = 64;
/** Lado da View-base que a matriz transforma em paralelogramo da área (valor interno). */
const DIAMOND_BASE_PX = 100;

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
  selectedObjectId: string | null;
  onObjectPress?: (object: SceneObject) => void;
  /** Célula (inteira, dentro do layout) tocada fora de qualquer objeto. */
  onGridPress?: (cell: GridCoordinate) => void;
  camera: IslandCamera;
  /** Registro de sprites. Mantenha a referência estável (useCallback/useMemo). */
  resolveSprite: SpriteResolver;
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
 * Preenche a área ocupada na grade. Uma View quadrada de DIAMOND_BASE_PX recebe o mapa afim que
 * leva o eixo +x da grade a (tileW/2, tileH/2)·zoom e o eixo +y a (−tileW/2, tileH/2)·zoom,
 * partindo do vértice superior (transformOrigin no canto superior esquerdo). O mapa é aplicado
 * como rotate → skewX → scale (ver `decomposeAffine`): `matrix` não é portável para a Web.
 */
const FootprintDiamond = memo(function FootprintDiamond(props: DiamondProps) {
  const { position, footprint, projection, camera, viewport, color } = props;
  const rotated = getRotatedFootprint(footprint, position.rotation ?? 0);
  if (!rotated) return null;
  const parts = decomposeAffine(getFootprintAffine(rotated, projection, camera.zoom, DIAMOND_BASE_PX));
  if (!parts) return null;

  const top = worldToViewport(gridToScreen({ x: position.x, y: position.y }, projection), camera, viewport);

  return (
    <View
      style={{
        position: 'absolute',
        left: top.x,
        top: top.y,
        width: DIAMOND_BASE_PX,
        height: DIAMOND_BASE_PX,
        backgroundColor: color,
        transformOrigin: 'top left',
        transform: [
          { rotate: `${parts.rotation}rad` },
          { skewX: `${parts.skewX}rad` },
          { scaleX: parts.scaleX },
          { scaleY: parts.scaleY },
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
    onObjectPress,
    onGridPress,
    camera,
    resolveSprite,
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

  // A câmera é uma prop; o limite visual é aplicado aqui, sem alterar nada da grade.
  const effectiveCamera = useMemo(() => {
    if (!layoutValid || layout === null || !projectionValid || !cameraValid || viewport === null) return camera;
    return clampCameraToBounds(camera, viewport, getIslandWorldBounds(layout, projection), boundsPadding);
  }, [layoutValid, layout, projectionValid, cameraValid, viewport, camera, projection, boundsPadding]);

  const handleTap = useCallback(
    (point: ScreenPoint) => {
      if (!layoutValid || layout === null || !projectionValid || !cameraValid || viewport === null) return;
      const world = viewportToWorld(point, effectiveCamera, viewport);

      const pickedId = pickObjectAt(world, projection, renderables);
      if (pickedId !== null) {
        const hit = renderables.find((renderable) => renderable.id === pickedId);
        if (hit) onObjectPress?.(hit.object);
        return;
      }

      const cell = screenToCell(world, projection);
      if (cell.x >= 0 && cell.y >= 0 && cell.x < layout.width && cell.y < layout.height) {
        onGridPress?.(cell);
      }
    },
    [layoutValid, layout, projectionValid, cameraValid, viewport, effectiveCamera, projection, renderables, onObjectPress, onGridPress],
  );

  // Responder do container: único alvo de toque (os filhos ficam com pointerEvents "none"),
  // então locationX/Y sempre são relativos ao viewport. Funciona igual no Android e na Web.
  const pressStart = useRef<ScreenPoint | null>(null);

  const handleGrant = useCallback((event: GestureResponderEvent) => {
    const { locationX, locationY } = event.nativeEvent;
    pressStart.current =
      Number.isFinite(locationX) && Number.isFinite(locationY) ? { x: locationX, y: locationY } : null;
  }, []);

  const handleRelease = useCallback(
    (event: GestureResponderEvent) => {
      const start = pressStart.current;
      pressStart.current = null;
      if (!start) return;
      const { locationX, locationY } = event.nativeEvent;
      const moved =
        Number.isFinite(locationX) && Number.isFinite(locationY)
          ? Math.hypot(locationX - start.x, locationY - start.y)
          : 0;
      if (moved > TAP_SLOP_PX) return;
      handleTap(start);
    },
    [handleTap],
  );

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

  const ready = viewport !== null && viewport.width > 0 && viewport.height > 0;

  return (
    <View
      style={[styles.container, style]}
      testID={testID}
      onLayout={handleLayout}
      onStartShouldSetResponder={() => true}
      onResponderGrant={handleGrant}
      onResponderRelease={handleRelease}
      onResponderTerminationRequest={() => true}
    >
      {ready ? (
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
            const selected = renderable.id === selectedObjectId;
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
