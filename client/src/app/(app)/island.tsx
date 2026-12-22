import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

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
import type { Habitat, Island, OwnedDragon } from '@/lib/types';

type Feedback = {
  tone: 'success' | 'error';
  message: string;
};

export default function IslandScreen() {
  const { signOut, token } = useAuth();
  const [island, setIsland] = useState<Island | null>(null);
  const [habitats, setHabitats] = useState<Habitat[]>([]);
  const [dragons, setDragons] = useState<OwnedDragon[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const load = useCallback(async () => {
    if (!token) {
      return;
    }

    try {
      const [islandResponse, dragonsResponse] = await Promise.all([
        api.getIsland(token),
        api.getMyDragons(token),
      ]);

      setIsland(islandResponse.island);
      setHabitats(islandResponse.habitats);
      setDragons(dragonsResponse.dragons);
      setError(null);
    } catch (caught) {
      if (isUnauthorizedError(caught)) {
        void signOut();
        return;
      }

      setError(getRequestErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [signOut, token]);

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
        const response = await api.assignDragonHabitat(token, {
          dragonId: dragon.ownership_id,
          habitatId,
        });
        await load();
        setFeedback({ tone: 'success', message: response.mensagem });
      } catch (caught) {
        if (isUnauthorizedError(caught)) {
          void signOut();
          return;
        }

        setFeedback({ tone: 'error', message: getRequestErrorMessage(caught) });
      } finally {
        setBusyKey(null);
      }
    },
    [busyKey, load, signOut, token],
  );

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
