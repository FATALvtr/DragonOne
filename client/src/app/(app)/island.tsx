import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { DragonVisual } from '@/components/game/dragon-visual';
import { EmptyState, ErrorBanner, InlineMessage, LoadingState } from '@/components/game/feedback';
import { PrimaryButton } from '@/components/game/primary-button';
import { ProgressBar } from '@/components/game/progress-bar';
import { ScreenContainer } from '@/components/game/screen-container';
import { DragonColors, getElementVisual } from '@/constants/dragon-theme';
import { useAuth } from '@/context/auth-context';
import { api } from '@/lib/api';
import { splitElements } from '@/lib/game-logic';
import { getRequestErrorMessage, isUnauthorizedError } from '@/lib/http';
import { isOfflineQueuedError } from '@/lib/offline-queued-error';
import type { Habitat, Island, OwnedDragon, WorldResponse } from '@/lib/types';

type Feedback = {
  tone: 'success' | 'error';
  message: string;
};

function formatPlan(config: Record<string, unknown>, key: string): string {
  const plan = config[key];
  if (!plan || typeof plan !== 'object' || Array.isArray(plan)) return 'Configuração pendente';
  const record = plan as Record<string, unknown>;
  const cost = record.cost && typeof record.cost === 'object' && !Array.isArray(record.cost)
    ? Object.entries(record.cost as Record<string, unknown>).map(([item, quantity]) => `${item} ${quantity}`).join(' · ')
    : 'sem custo definido';
  const duration = typeof record.durationSeconds === 'number' ? record.durationSeconds : null;
  return `${cost}${duration === null ? '' : ` · ${duration}s`}`;
}

export default function IslandScreen() {
  const { signOut, token } = useAuth();
  const [island, setIsland] = useState<Island | null>(null);
  const [habitats, setHabitats] = useState<Habitat[]>([]);
  const [dragons, setDragons] = useState<OwnedDragon[]>([]);
  const [world, setWorld] = useState<WorldResponse | null>(null);
  const [playerWorlds, setPlayerWorlds] = useState<{ world_key: string; name: string; player_state: string }[]>([]);
  const [selectedWorldKey, setSelectedWorldKey] = useState('normal');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [placementX, setPlacementX] = useState('');
  const [placementY, setPlacementY] = useState('');

  const load = useCallback(async () => {
    if (!token) {
      return;
    }

    try {
      const [islandResponse, dragonsResponse, worldResponse, worldsResponse] = await Promise.all([
        selectedWorldKey === 'normal' ? api.getIsland(token) : Promise.resolve(null),
        api.getMyDragons(token, selectedWorldKey),
        api.getWorld(token, selectedWorldKey),
        api.getWorlds(token),
      ]);

      setIsland(islandResponse?.island ?? (worldResponse.island ? {
        id: worldResponse.island.id, name: worldResponse.island.name,
        level: worldResponse.island.level, created_at: worldResponse.island.created_at,
      } : null));
      setHabitats(worldResponse.habitats.map((habitat) => ({
        id: habitat.id, name: habitat.name, element: habitat.element,
        capacity: habitat.capacity, dragons_count: habitat.dragons_count,
      })));
      setDragons(dragonsResponse.dragons);
      setWorld(worldResponse);
      setPlayerWorlds(worldsResponse.worlds.map(({ world_key, name, player_state }) => ({ world_key, name, player_state })));
      if (!worldsResponse.worlds.some(item => item.world_key === selectedWorldKey && item.player_state === 'active')) {
        setSelectedWorldKey('normal');
      }
      setError(null);
    } catch (caught) {
      if (selectedWorldKey !== 'normal') setSelectedWorldKey('normal');
      if (isUnauthorizedError(caught)) {
        void signOut();
        return;
      }

      setError(getRequestErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [selectedWorldKey, signOut, token]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const handleRetry = useCallback(() => {
    setError(null);
    setLoading(true);
    void load();
  }, [load]);

  const handleAssign = useCallback(
    async (dragon: OwnedDragon, habitatId: number | null) => {
      if (!token || busyKey) {
        return;
      }

      const key =
        habitatId === null
          ? `remove-${dragon.ownership_id}`
          : `assign-${dragon.ownership_id}-${habitatId}`;

      setBusyKey(key);
      setFeedback(null);

      try {
        const response = await api.assignWorldHabitat(token, selectedWorldKey, {
          dragonId: dragon.ownership_id,
          habitatId,
        });
        await load();
        setFeedback({ tone: 'success', message: response.habitat ? 'Dragão acomodado no habitat.' : 'Dragão retirado do habitat.' });
      } catch (caught) {
        if (isOfflineQueuedError(caught)) {
          setFeedback({ tone: 'success', message: caught.message });
          return;
        }
        if (isUnauthorizedError(caught)) {
          void signOut();
          return;
        }

        setFeedback({ tone: 'error', message: getRequestErrorMessage(caught) });
      } finally {
        setBusyKey(null);
      }
    },
    [busyKey, load, selectedWorldKey, signOut, token],
  );

  const handleBuild = useCallback(async (buildingKey: string) => {
    if (!token || !world?.island || busyKey) return;
    const usesLayout = Boolean(world.world.config.layout);
    if (usesLayout && (!/^\d+$/.test(placementX) || !/^\d+$/.test(placementY))) {
      setFeedback({ tone: 'error', message: 'Informe as coordenadas x e y da construção.' });
      return;
    }
    const key = `build-${buildingKey}-${Date.now()}`;
    setBusyKey(key);
    setFeedback(null);
    try {
      const position = usesLayout ? { x: Number(placementX), y: Number(placementY) } : {};
      const response = await api.constructBuilding(token, world.world.world_key, world.island.id, buildingKey, position, key);
      await load();
      setFeedback({ tone: 'success', message: response.building.state === 'completed' ? 'Construção concluída.' : 'Construção iniciada.' });
    } catch (caught) {
      if (isOfflineQueuedError(caught)) setFeedback({ tone: 'success', message: caught.message });
      else if (isUnauthorizedError(caught)) void signOut();
      else setFeedback({ tone: 'error', message: getRequestErrorMessage(caught) });
    } finally {
      setBusyKey(null);
    }
  }, [busyKey, load, placementX, placementY, signOut, token, world]);

  const handleUpgrade = useCallback(async (buildingId: number) => {
    if (!token || !world?.island || busyKey) return;
    const key = `upgrade-${buildingId}-${Date.now()}`;
    setBusyKey(key);
    setFeedback(null);
    try {
      const response = await api.upgradeBuilding(token, world.world.world_key, world.island.id, buildingId, key);
      await load();
      setFeedback({ tone: 'success', message: response.building.state === 'completed' ? 'Melhoria concluída.' : 'Melhoria iniciada.' });
    } catch (caught) {
      if (isOfflineQueuedError(caught)) setFeedback({ tone: 'success', message: caught.message });
      else if (isUnauthorizedError(caught)) void signOut();
      else setFeedback({ tone: 'error', message: getRequestErrorMessage(caught) });
    } finally {
      setBusyKey(null);
    }
  }, [busyKey, load, signOut, token, world]);

  const handleCollect = useCallback(async (buildingId: number) => {
    if (!token || !world?.island || busyKey) return;
    const key = `collect-${buildingId}-${Date.now()}`;
    setBusyKey(key); setFeedback(null);
    try {
      const response = await api.collectBuildingProduction(token, world.world.world_key, world.island.id, buildingId, key);
      await load();
      setFeedback({ tone: 'success', message: response.production.amount > 0
        ? `Coletado: ${response.production.amount} ${response.production.itemName}.`
        : `ProduÃ§Ã£o ainda nÃ£o pronta${response.production.nextAt ? `; prÃ³xima coleta em ${response.production.nextAt}.` : '.'}` });
    } catch (caught) {
      if (isOfflineQueuedError(caught)) setFeedback({ tone: 'success', message: caught.message });
      else if (isUnauthorizedError(caught)) void signOut();
      else setFeedback({ tone: 'error', message: getRequestErrorMessage(caught) });
    } finally { setBusyKey(null); }
  }, [busyKey, load, signOut, token, world]);

  const showInitialLoading =
    loading && island === null && habitats.length === 0 && dragons.length === 0 && !error;

  return (
    <ScreenContainer
      eyebrow="SEU TERRITÓRIO"
      title="Ilha"
      subtitle="Acomode seus dragões em habitats compatíveis com o elemento de cada um."
      refreshing={refreshing}
      onRefresh={() => {
        void handleRefresh();
      }}
    >
      {feedback ? <InlineMessage tone={feedback.tone} message={feedback.message} /> : null}

      {error ? <ErrorBanner message={error} onRetry={handleRetry} /> : null}

      {showInitialLoading ? (
        <LoadingState label="Carregando sua ilha..." />
      ) : (
        <>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Seus mundos</Text>
            <View style={styles.worldSwitch}>
              {playerWorlds.map((item) => (
                <PrimaryButton
                  key={item.world_key}
                  label={item.player_state === 'active' ? item.name : `${item.name} · ${item.player_state}`}
                  variant={item.world_key === selectedWorldKey ? 'primary' : 'secondary'}
                  size="sm"
                  disabled={item.player_state !== 'active' || busyKey !== null}
                  onPress={() => {
                    if (item.player_state === 'active') {
                      setLoading(true);
                      setIsland(null);
                      setHabitats([]);
                      setDragons([]);
                      setWorld(null);
                      setSelectedWorldKey(item.world_key);
                    }
                  }}
                />
              ))}
            </View>
          </View>
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{island?.name ?? 'Sua ilha'}</Text>
              {island ? (
                <Text style={styles.sectionCount}>Nível da ilha {island.level}</Text>
              ) : null}
            </View>
            {habitats.length === 0 ? (
              <EmptyState
                icon="🏝️"
                title="Nenhum habitat"
                description="Sua ilha ainda não possui habitats disponíveis."
              />
            ) : (
              habitats.map((habitat) => {
                const visual = getElementVisual(habitat.element);
                const occupancy = habitat.capacity > 0 ? habitat.dragons_count / habitat.capacity : 0;

                return (
                  <View key={habitat.id} style={styles.habitatCard}>
                    <View style={styles.habitatHeader}>
                      <DragonVisual element={habitat.element} size={48} />
                      <View style={styles.habitatInfo}>
                        <Text style={styles.habitatName}>{habitat.name}</Text>
                        <Text style={[styles.habitatElement, { color: visual.color }]}>
                          {habitat.element}
                        </Text>
                      </View>
                      <Text style={styles.habitatCount}>
                        {habitat.dragons_count}/{habitat.capacity}
                      </Text>
                    </View>
                    <ProgressBar value={occupancy} height={6} color={visual.color} />
                  </View>
                );
              })
            )}
          </View>

          {world ? (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>{world.world.name}</Text>
                <Text style={styles.sectionCount}>Construções</Text>
              </View>
              {world.availableBuildings.length === 0 ? (
                <EmptyState
                  title="Sem construções disponíveis"
                  description="Novas construções aparecem aqui quando forem habilitadas para este mundo."
                />
              ) : (
                <>
                {world.world.config.layout ? (
                  <View style={styles.placementRow}>
                    <Text style={styles.sectionHint}>Posição configurada</Text>
                    <TextInput
                      accessibilityLabel="Coordenada X"
                      keyboardType="number-pad"
                      value={placementX}
                      onChangeText={setPlacementX}
                      placeholder="x"
                      placeholderTextColor={DragonColors.textMuted}
                      style={styles.placementInput}
                    />
                    <TextInput
                      accessibilityLabel="Coordenada Y"
                      keyboardType="number-pad"
                      value={placementY}
                      onChangeText={setPlacementY}
                      placeholder="y"
                      placeholderTextColor={DragonColors.textMuted}
                      style={styles.placementInput}
                    />
                  </View>
                ) : null}
                {world.availableBuildings.map((item) => (
                <View key={item.building_key} style={styles.card}>
                  <View style={styles.cardHeader}>
                    <View style={styles.cardInfo}>
                      <Text style={styles.dragonName}>
                        {typeof item.config.name === 'string' ? item.config.name : item.building_key}
                      </Text>
                      <Text style={styles.dragonMeta}>{item.category}</Text>
                      <Text style={styles.currentHabitat}>{formatPlan(item.config, 'construction')}</Text>
                    </View>
                  </View>
                  <PrimaryButton
                    label={`CONSTRUIR ${item.building_key.toUpperCase()}`}
                    variant="primary"
                    size="sm"
                    fullWidth
                    disabled={busyKey !== null || !world.island}
                    loading={busyKey?.startsWith(`build-${item.building_key}-`) ?? false}
                    onPress={() => { void handleBuild(item.building_key); }}
                  />
                </View>
                ))}
                </>
              )}
              {world.buildings.map((building) => (
                <View key={building.id} style={styles.card}>
                  <View style={styles.cardHeader}>
                    <View style={styles.cardInfo}>
                      <Text style={styles.dragonName}>{building.building_key}</Text>
                      <Text style={styles.dragonMeta}>Nível {building.level} · {building.state}</Text>
                      {building.config?.upgrades && typeof building.config.upgrades === 'object' && !Array.isArray(building.config.upgrades) ? (
                        <Text style={styles.currentHabitat}>
                          {formatPlan(building.config.upgrades as Record<string, unknown>, String(building.level + 1))}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                  {building.state === 'completed' ? (
                    <>
                      {building.config?.production && typeof building.config.production === 'object' && !Array.isArray(building.config.production) ? (
                        <PrimaryButton label="COLETAR PRODUÃ‡ÃƒO" variant="primary" size="sm" fullWidth
                          disabled={busyKey !== null} loading={busyKey?.startsWith(`collect-${building.id}-`) ?? false}
                          onPress={() => { void handleCollect(building.id); }} />
                      ) : null}
                      <PrimaryButton
                        label="MELHORAR" variant="secondary" size="sm" fullWidth disabled={busyKey !== null}
                        loading={busyKey?.startsWith(`upgrade-${building.id}-`) ?? false}
                        onPress={() => { void handleUpgrade(building.id); }}
                      />
                    </>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}

          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Dragões</Text>
              <Text style={styles.sectionCount}>
                {dragons.length} {dragons.length === 1 ? 'dragão' : 'dragões'}
              </Text>
            </View>
            <Text style={styles.sectionHint}>
              Cada dragão pode ocupar um habitat compatível com o seu elemento.
            </Text>
            {dragons.length === 0 ? (
              <EmptyState
                title="Nenhum dragão"
                description="Sua coleção ainda não possui dragões para acomodar."
              />
            ) : (
              dragons.map((dragon) => {
                const elements = splitElements(dragon.primary_element, dragon.elements);
                const currentHabitat =
                  habitats.find((habitat) => habitat.id === dragon.world_habitat_id) ??
                  habitats.find((habitat) => habitat.id === dragon.habitat_id) ?? null;
                const compatible = habitats.filter((habitat) => elements.includes(habitat.element));
                const otherCompatible = compatible.filter(
                  (habitat) => habitat.id !== dragon.habitat_id,
                );
                const busy = busyKey !== null;

                return (
                  <View key={dragon.ownership_id} style={styles.card}>
                    <View style={styles.cardHeader}>
                      <DragonVisual element={dragon.primary_element} size={56} />
                      <View style={styles.cardInfo}>
                        <Text style={styles.dragonName}>{dragon.name}</Text>
                        <Text style={styles.dragonMeta}>
                          Nível {dragon.level} · {elements.join(' · ')}
                        </Text>
                        <Text style={styles.currentHabitat}>
                          {currentHabitat ? `Habitat: ${currentHabitat.name}` : 'Sem habitat'}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.actionsWrap}>
                      {compatible.length === 0 ? (
                        <Text style={styles.noHabitatText}>
                          Nenhum habitat compatível na sua ilha.
                        </Text>
                      ) : currentHabitat ? (
                        otherCompatible.map((habitat) => {
                          const full = habitat.dragons_count >= habitat.capacity;
                          const upperName = habitat.name.toUpperCase();

                          return (
                            <PrimaryButton
                              key={habitat.id}
                              label={full ? `MOVER PARA ${upperName} (LOTADO)` : `MOVER PARA ${upperName}`}
                              variant="secondary"
                              size="sm"
                              fullWidth
                              disabled={busy || full}
                              loading={busyKey === `assign-${dragon.ownership_id}-${habitat.id}`}
                              onPress={() => {
                                void handleAssign(dragon, habitat.id);
                              }}
                            />
                          );
                        })
                      ) : (
                        compatible.map((habitat) => {
                          const full = habitat.dragons_count >= habitat.capacity;
                          const upperName = habitat.name.toUpperCase();

                          return (
                            <PrimaryButton
                              key={habitat.id}
                              label={full ? `COLOCAR EM ${upperName} (LOTADO)` : `COLOCAR EM ${upperName}`}
                              variant="primary"
                              size="sm"
                              fullWidth
                              disabled={busy || full}
                              loading={busyKey === `assign-${dragon.ownership_id}-${habitat.id}`}
                              onPress={() => {
                                void handleAssign(dragon, habitat.id);
                              }}
                            />
                          );
                        })
                      )}
                      {currentHabitat ? (
                        <PrimaryButton
                          label="REMOVER"
                          variant="danger"
                          size="sm"
                          fullWidth
                          disabled={busy}
                          loading={busyKey === `remove-${dragon.ownership_id}`}
                          onPress={() => {
                            void handleAssign(dragon, null);
                          }}
                        />
                      ) : null}
                    </View>
                  </View>
                );
              })
            )}
          </View>
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 14,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
  },
  sectionTitle: {
    color: DragonColors.text,
    fontSize: 20,
    fontWeight: '800',
  },
  sectionCount: {
    color: DragonColors.goldSoft,
    fontSize: 13,
    fontWeight: '700',
  },
  sectionHint: {
    color: DragonColors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  placementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  placementInput: {
    minWidth: 72,
    minHeight: 42,
    borderWidth: 1,
    borderColor: DragonColors.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    color: DragonColors.text,
    backgroundColor: DragonColors.surface,
  },
  worldSwitch: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  habitatCard: {
    backgroundColor: DragonColors.surface,
    borderColor: DragonColors.border,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 12,
  },
  habitatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  habitatInfo: {
    flex: 1,
    gap: 2,
  },
  habitatName: {
    color: DragonColors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  habitatElement: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  habitatCount: {
    color: DragonColors.goldSoft,
    fontSize: 15,
    fontWeight: '800',
  },
  card: {
    backgroundColor: DragonColors.surface,
    borderColor: DragonColors.border,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    gap: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  cardInfo: {
    flex: 1,
    gap: 3,
  },
  dragonName: {
    color: DragonColors.text,
    fontSize: 17,
    fontWeight: '800',
  },
  dragonMeta: {
    color: DragonColors.textMuted,
    fontSize: 13,
  },
  currentHabitat: {
    color: DragonColors.goldSoft,
    fontSize: 13,
    fontWeight: '600',
  },
  actionsWrap: {
    gap: 10,
  },
  noHabitatText: {
    color: DragonColors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
});
