import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { DragonVisual } from '@/components/game/dragon-visual';
import { EmptyState, ErrorBanner, InlineMessage, LoadingState } from '@/components/game/feedback';
import { PrimaryButton } from '@/components/game/primary-button';
import { ProgressBar } from '@/components/game/progress-bar';
import { ScreenContainer } from '@/components/game/screen-container';
import { DragonColors, getRarityColor } from '@/constants/dragon-theme';
import { useAuth } from '@/context/auth-context';
import { useNow } from '@/hooks/use-now';
import { api } from '@/lib/api';
import {
  formatDuration,
  getCountdownFromFinishTime,
  getCountdownSeconds,
  getElapsedProgress,
  splitElements,
} from '@/lib/game-logic';
import { getRequestErrorMessage, isUnauthorizedError } from '@/lib/http';
import { isOfflineQueuedError } from '@/lib/offline-queued-error';
import type { BreedingRecipe, BreedingSession, OwnedDragon } from '@/lib/types';

type Feedback = {
  tone: 'success' | 'error';
  message: string;
};

const MIN_BREEDING_LEVEL = 4;

export default function BreedingScreen() {
  const { signOut, token } = useAuth();
  const [worldKey, setWorldKey] = useState('normal');
  const [worlds, setWorlds] = useState<{ world_key: string; name: string }[]>([]);
  const [sessions, setSessions] = useState<BreedingSession[]>([]);
  const [recipes, setRecipes] = useState<BreedingRecipe[]>([]);
  const [dragons, setDragons] = useState<OwnedDragon[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [fetchedAtMs, setFetchedAtMs] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const lastReadySignature = useRef('');

  const load = useCallback(async () => {
    if (!token) {
      return;
    }

    try {
      const worldsResponse = await api.getWorlds(token);
      const activeWorlds = worldsResponse.worlds.filter(world => world.availability === 'active' && world.player_state === 'active');
      setWorlds(activeWorlds.map(({ world_key, name }) => ({ world_key, name })));
      const selectedWorld = activeWorlds.some(world => world.world_key === worldKey) ? worldKey : activeWorlds[0]?.world_key;
      if (!selectedWorld) throw new Error('Você ainda não tem um mundo ativo para reprodução.');
      if (selectedWorld !== worldKey) setWorldKey(selectedWorld);
      const [sessionsResponse, recipesResponse, dragonsResponse] = await Promise.all([
        api.getBreedingSessions(token, selectedWorld),
        api.getRecipes(token, selectedWorld),
        api.getMyDragons(token, selectedWorld),
      ]);

      setSessions(sessionsResponse.reproducoes);
      setRecipes(recipesResponse.receitas);
      setDragons(dragonsResponse.dragons);
      setFetchedAtMs(Date.now());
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
  }, [signOut, token, worldKey]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const nowMs = useNow(!loading && (sessions.length > 0 || dragons.length > 0));
  const activeNow = Math.max(nowMs, fetchedAtMs);

  const readySignature = useMemo(() => {
    const readyItems: string[] = [];

    for (const session of sessions) {
      if (session.status === 'breeding') {
        const remaining = getCountdownFromFinishTime(session.termina_em, fetchedAtMs, activeNow);

        if (session.pronta || remaining === 0) {
          readyItems.push(`s${session.id}`);
        }
      }

      if (
        session.ovo &&
        session.ovo.status === 'incubating' &&
        (session.ovo.pronto ||
          getCountdownSeconds(session.ovo.restante_segundos, fetchedAtMs, activeNow) === 0)
      ) {
        readyItems.push(`e${session.ovo.id}`);
      }
    }

    return readyItems.join(',');
  }, [activeNow, fetchedAtMs, sessions]);

  useEffect(() => {
    if (!readySignature) {
      lastReadySignature.current = '';
      return;
    }

    if (lastReadySignature.current === readySignature) {
      return;
    }

    lastReadySignature.current = readySignature;
    void load();
  }, [load, readySignature]);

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

  const handleToggleParent = useCallback(
    (dragon: OwnedDragon) => {
      if (busyKey || dragon.level < MIN_BREEDING_LEVEL) {
        return;
      }

      setSelectedIds((current) => {
        if (current.includes(dragon.ownership_id)) {
          return current.filter((id) => id !== dragon.ownership_id);
        }

        if (current.length >= 2) {
          return current;
        }

        return [...current, dragon.ownership_id];
      });
    },
    [busyKey],
  );

  const handleStart = useCallback(async () => {
    if (!token || busyKey || selectedIds.length !== 2) {
      return;
    }

    setBusyKey('start');
    setFeedback(null);

    try {
      const response = await api.startBreeding(token, {
        parent1Id: selectedIds[0],
        parent2Id: selectedIds[1],
        worldKey,
      });
      setSelectedIds([]);
      await load();
      setFeedback({ tone: 'success', message: response.mensagem });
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
  }, [busyKey, load, selectedIds, signOut, token, worldKey]);

  const handleComplete = useCallback(
    async (sessionId: number) => {
      if (!token || busyKey) {
        return;
      }

      setBusyKey(`complete-${sessionId}`);
      setFeedback(null);

      try {
        const response = await api.completeBreeding(token, sessionId);
        await load();
        setFeedback({ tone: 'success', message: response.mensagem });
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
    [busyKey, load, signOut, token],
  );

  const handleCancel = useCallback(
    async (sessionId: number) => {
      if (!token || busyKey) {
        return;
      }

      setBusyKey(`cancel-${sessionId}`);
      setFeedback(null);

      try {
        const response = await api.cancelBreeding(token, sessionId);
        await load();
        setFeedback({ tone: 'success', message: response.mensagem });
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
    [busyKey, load, signOut, token],
  );

  const showInitialLoading = loading && fetchedAtMs === 0 && !error;
  const remainingSelections = 2 - selectedIds.length;

  return (
    <ScreenContainer
      eyebrow="NINHO E CRUZAMENTOS"
      title="Reprodução"
      subtitle="Una dois dragões compatíveis para gerar um ovo."
      refreshing={refreshing}
      onRefresh={() => {
        void handleRefresh();
      }}
    >
      {worlds.length > 1 ? (
        <View style={styles.worldRow}>
          {worlds.map(world => (
            <Pressable key={world.world_key} accessibilityRole="button" accessibilityState={{ selected: worldKey === world.world_key }}
              style={[styles.worldChip, worldKey === world.world_key && styles.worldChipSelected]}
              onPress={() => { setSelectedIds([]); setWorldKey(world.world_key); }}>
              <Text style={styles.worldLabel}>{world.name}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {feedback ? <InlineMessage tone={feedback.tone} message={feedback.message} /> : null}

      {error ? <ErrorBanner message={error} onRetry={handleRetry} /> : null}

      {showInitialLoading ? (
        <LoadingState label="Carregando o ninho..." />
      ) : (
        <>
          <View style={styles.requirementBox}>
            <Text style={styles.requirementTitle}>Requisitos</Text>
            <Text style={styles.requirementText}>
              Escolha 2 dragões diferentes com nível {MIN_BREEDING_LEVEL} ou superior.
            </Text>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Escolher pais</Text>
            {dragons.length === 0 ? (
              <EmptyState
                title="Nenhum dragão"
                description="Sua coleção ainda não possui dragões para reprodução."
              />
            ) : (
              dragons.map((dragon) => {
                const selected = selectedIds.includes(dragon.ownership_id);
                const eligible = dragon.level >= MIN_BREEDING_LEVEL;
                const selectable = eligible && (selected || selectedIds.length < 2);
                const disabled = !selectable || busyKey !== null;
                const elements = splitElements(dragon.primary_element, dragon.elements).join(' · ');

                let statusLabel = `Nível mínimo: ${MIN_BREEDING_LEVEL}`;

                if (selected) {
                  statusLabel = 'Selecionado';
                } else if (eligible) {
                  statusLabel = selectable ? 'Disponível' : 'Limite de 2 atingido';
                }

                return (
                  <Pressable
                    key={dragon.ownership_id}
                    onPress={() => handleToggleParent(dragon)}
                    disabled={disabled}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected, disabled }}
                    accessibilityLabel={`${dragon.name}, nível ${dragon.level}`}
                    style={[
                      styles.parentCard,
                      selected ? styles.parentCardSelected : null,
                      disabled && !selected ? styles.parentCardDisabled : null,
                    ]}
                  >
                    <DragonVisual element={dragon.primary_element} size={52} />
                    <View style={styles.parentInfo}>
                      <Text style={styles.parentName}>{dragon.name}</Text>
                      <Text style={styles.parentMeta}>
                        Nv. {dragon.level} · {elements}
                      </Text>
                      <Text
                        style={[
                          styles.parentStatus,
                          selected ? styles.parentStatusSelected : null,
                          !eligible ? styles.parentStatusLocked : null,
                        ]}
                      >
                        {statusLabel.toUpperCase()}
                      </Text>
                    </View>
                  </Pressable>
                );
              })
            )}
            {remainingSelections > 0 ? (
              <Text style={styles.hint}>
                {remainingSelections === 2
                  ? 'Selecione 2 dragões elegíveis para iniciar.'
                  : 'Selecione mais 1 dragão elegível para iniciar.'}
              </Text>
            ) : null}
            <PrimaryButton
              label="INICIAR REPRODUÇÃO"
              fullWidth
              disabled={selectedIds.length !== 2 || busyKey !== null}
              loading={busyKey === 'start'}
              onPress={() => {
                void handleStart();
              }}
            />
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Receitas</Text>
            {recipes.length === 0 ? (
              <EmptyState
                icon="📜"
                title="Nenhuma receita"
                description="Não há combinações cadastradas no momento."
              />
            ) : (
              recipes.map((recipe) => (
                <View key={recipe.id} style={styles.card}>
                  <Text style={styles.recipeParents}>
                    {recipe.pais.map((parent) => parent.nome).join(' + ')}
                  </Text>
                  <Text style={styles.recipeResult}>
                    {recipe.resultados
                      .map((result) => `${result.nome} (${result.raridade}, peso ${result.peso})`)
                      .join(' · ')}
                  </Text>
                  <Text style={styles.recipeTime}>
                    Reprodução: {formatDuration(recipe.reproducao_segundos)} · Incubação:{' '}
                    {formatDuration(recipe.incubacao_segundos)}
                  </Text>
                </View>
              ))
            )}
          </View>

          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Suas reproduções</Text>
              <Text style={styles.sectionCount}>
                {sessions.length} {sessions.length === 1 ? 'sessão' : 'sessões'}
              </Text>
            </View>
            {sessions.length === 0 ? (
              <EmptyState
                icon="💞"
                title="Nenhuma reprodução em andamento"
                description="Escolha dois dragões elegíveis e inicie uma reprodução."
              />
            ) : (
              sessions.map((session) => {
                const isBreeding = session.status === 'breeding';
                const remaining = isBreeding
                  ? getCountdownFromFinishTime(session.termina_em, fetchedAtMs, activeNow)
                  : 0;
                const ready = isBreeding && (session.pronta || remaining === 0);
                const progress = isBreeding
                  ? getElapsedProgress(session.iniciada_em, session.termina_em, remaining)
                  : 1;
                const eggRemaining =
                  session.ovo && session.ovo.status === 'incubating'
                    ? getCountdownSeconds(session.ovo.restante_segundos, fetchedAtMs, activeNow)
                    : 0;
                const statusLabel = isBreeding
                  ? 'Em reprodução'
                  : session.status === 'completed'
                    ? 'Concluída'
                    : session.status === 'cancelled'
                      ? 'Cancelada'
                      : session.status;

                return (
                  <View key={session.id} style={styles.card}>
                    <View style={styles.sessionHeader}>
                      <Text style={styles.sessionParents}>
                        {session.pais.map((parent) => parent.nome).join(' + ') || 'Reprodução'}
                      </Text>
                      <Text
                        style={[
                          styles.sessionStatus,
                          isBreeding
                            ? styles.statusBreeding
                            : session.status === 'completed'
                              ? styles.statusCompleted
                              : styles.statusCancelled,
                        ]}
                      >
                        {statusLabel}
                      </Text>
                    </View>
                    {session.pais.length > 0 ? (
                      <Text style={styles.sessionMeta}>
                        {session.pais
                          .map((parent) => `${parent.nome} (Nv. ${parent.nivel})`)
                          .join(' · ')}
                      </Text>
                    ) : null}
                    {isBreeding ? (
                      <>
                        <Text style={styles.countdown}>
                          {ready
                            ? 'Pronto para coletar o ovo'
                            : `Faltam ${formatDuration(remaining)}`}
                        </Text>
                        <ProgressBar value={progress} height={6} />
                        <PrimaryButton
                          label="COLETAR OVO"
                          fullWidth
                          disabled={!ready || busyKey !== null}
                          loading={busyKey === `complete-${session.id}`}
                          onPress={() => {
                            void handleComplete(session.id);
                          }}
                        />
                        <PrimaryButton
                          label="CANCELAR"
                          variant="danger"
                          fullWidth
                          disabled={busyKey !== null}
                          loading={busyKey === `cancel-${session.id}`}
                          onPress={() => {
                            void handleCancel(session.id);
                          }}
                        />
                      </>
                    ) : null}
                    {session.ovo ? (
                      <View style={styles.eggBox}>
                        <Text style={styles.eggTitle}>Ovo: {session.ovo.nome}</Text>
                        <Text
                          style={[
                            styles.eggRarity,
                            { color: getRarityColor(session.ovo.raridade) },
                          ]}
                        >
                          {session.ovo.raridade}
                        </Text>
                        {session.ovo.status === 'incubating' ? (
                          <Text style={styles.eggInfo}>
                            {session.ovo.pronto || eggRemaining === 0
                              ? 'Incubação concluída · pronto para chocar na aba Ovos'
                              : `Incubando · choca em ${formatDuration(eggRemaining)}`}
                          </Text>
                        ) : (
                          <Text style={styles.eggInfo}>
                            {session.ovo.status === 'hatched' ? 'Chocado' : session.ovo.status}
                          </Text>
                        )}
                      </View>
                    ) : null}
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
  worldRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  worldChip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: DragonColors.border, backgroundColor: DragonColors.surface },
  worldChipSelected: { borderColor: DragonColors.gold, backgroundColor: DragonColors.surfaceRaised },
  worldLabel: { color: DragonColors.text, fontSize: 13, fontWeight: '700' },
  requirementBox: {
    backgroundColor: DragonColors.infoSurface,
    borderColor: DragonColors.infoBorder,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 4,
  },
  requirementTitle: {
    color: DragonColors.info,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  requirementText: {
    color: DragonColors.text,
    fontSize: 14,
    lineHeight: 20,
  },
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
  hint: {
    color: DragonColors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  parentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: DragonColors.surface,
    borderColor: DragonColors.border,
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
  },
  parentCardSelected: {
    borderColor: DragonColors.gold,
    backgroundColor: DragonColors.surfaceStrong,
  },
  parentCardDisabled: {
    opacity: 0.5,
  },
  parentInfo: {
    flex: 1,
    gap: 2,
  },
  parentName: {
    color: DragonColors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  parentMeta: {
    color: DragonColors.textMuted,
    fontSize: 13,
  },
  parentStatus: {
    color: DragonColors.textDim,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  parentStatusSelected: {
    color: DragonColors.gold,
  },
  parentStatusLocked: {
    color: DragonColors.danger,
  },
  card: {
    backgroundColor: DragonColors.surface,
    borderColor: DragonColors.border,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
  recipeParents: {
    color: DragonColors.text,
    fontSize: 15,
    fontWeight: '800',
  },
  recipeResult: {
    color: DragonColors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  recipeTime: {
    color: DragonColors.goldSoft,
    fontSize: 13,
    fontWeight: '600',
  },
  sessionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  sessionParents: {
    flex: 1,
    color: DragonColors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  sessionStatus: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  statusBreeding: {
    color: DragonColors.gold,
  },
  statusCompleted: {
    color: DragonColors.success,
  },
  statusCancelled: {
    color: DragonColors.danger,
  },
  sessionMeta: {
    color: DragonColors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  countdown: {
    color: DragonColors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  eggBox: {
    backgroundColor: DragonColors.surfaceRaised,
    borderColor: DragonColors.borderStrong,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  eggTitle: {
    color: DragonColors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  eggRarity: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  eggInfo: {
    color: DragonColors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
});
