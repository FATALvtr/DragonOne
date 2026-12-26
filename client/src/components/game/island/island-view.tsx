/**
 * island-view.tsx — adaptador entre a tela da ilha e a engine isométrica.
 *
 * Recebe o `WorldResponse` e os dragões do jogador, monta o modelo de cena com
 * `createSceneModelFromWorld` e desenha `IslandScene` com câmera e seleção controladas por
 * `useIslandInteraction`. Não altera dados nem chama a API: a posição lógica continua vinda do backend.
 *
 * Ainda não há registro de sprites: `resolveSprite` devolve `null` e a cena mostra as áreas lógicas
 * (`showFootprints`).
 */

import { useCallback, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { OwnedDragon, WorldResponse } from '@/lib/types';
import {
  createIslandCamera,
  getIslandWorldBounds,
  type IslandCamera,
  type IslandProjectionConfig,
} from './island-projection.ts';
import { IslandScene, type SceneSelection, type SpriteResolver } from './island-scene.tsx';
import { createSceneModelFromWorld } from './island-scene-model.ts';
import { useIslandInteraction } from './use-island-interaction.ts';

/** Valores de conveniência (não calibrados contra o jogo original). */
const PROJECTION: IslandProjectionConfig = { tileWidth: 128, tileHeight: 64, originX: 0, originY: 0 };

const noSprite: SpriteResolver = () => null;

export type IslandViewProps = {
  world: WorldResponse;
  dragons: readonly OwnedDragon[];
  /** Id da cena (`kind:sourceId`) do objeto selecionado, ou `null` quando a seleção é limpa. */
  onObjectSelect?: (id: string | null) => void;
};

export function IslandView({ world, dragons, onObjectSelect }: IslandViewProps) {
  const model = useMemo(() => createSceneModelFromWorld(world, dragons), [world, dragons]);
  const layout = model.layout.status === 'configured' ? model.layout.layout : null;

  if (layout === null) {
    return (
      <View style={styles.notice}>
        <Text style={styles.noticeText}>Layout da ilha não configurado para este mundo.</Text>
      </View>
    );
  }

  // `key` recria a câmera quando o mundo ou o tamanho da grade mudam.
  const key = `${world.world.world_key}:${layout.width}x${layout.height}`;
  return (
    <IslandViewInner
      key={key}
      model={model}
      layout={layout}
      onObjectSelect={onObjectSelect}
    />
  );
}

type InnerProps = {
  model: ReturnType<typeof createSceneModelFromWorld>;
  layout: { width: number; height: number };
  onObjectSelect?: (id: string | null) => void;
};

function IslandViewInner({ model, layout, onObjectSelect }: InnerProps) {
  const initialCamera = useMemo<IslandCamera>(() => {
    const bounds = getIslandWorldBounds(layout, PROJECTION);
    return createIslandCamera({
      centerX: bounds.x + bounds.width / 2,
      centerY: bounds.y + bounds.height / 2,
    });
  }, [layout]);

  const interaction = useIslandInteraction(initialCamera);
  const { sceneProps, select } = interaction;

  const handleSelectionChange = useCallback(
    (selection: SceneSelection | null) => {
      select(selection);
      onObjectSelect?.(selection?.id ?? null);
    },
    [select, onObjectSelect],
  );

  return (
    <IslandScene
      {...sceneProps}
      onSelectionChange={handleSelectionChange}
      layout={layout}
      projection={PROJECTION}
      buildings={model.buildings}
      habitats={model.habitats}
      dragons={model.dragons}
      resolveSprite={noSprite}
      showFootprints
      style={styles.scene}
    />
  );
}

const styles = StyleSheet.create({
  scene: { flex: 1 },
  notice: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  noticeText: { color: '#ffffff', textAlign: 'center' },
});
