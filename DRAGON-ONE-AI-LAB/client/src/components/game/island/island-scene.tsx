/**
 * Cena isométrica: palco, máscara, animação e câmera.
 *
 * @dragon-one:mask-system
 * Gerado por tools/setup-mask-system.mjs — não editar o cabeçalho.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
