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
  getCountdownSeconds,
  getElapsedProgress,
  parseServerDate,
} from '@/lib/game-logic';
import { getRequestErrorMessage, isUnauthorizedError } from '@/lib/http';
import { isOfflineQueuedError } from '@/lib/offline-queued-error';
import type { EggListItem } from '@/lib/types';

type Feedback = {
  tone: 'success' | 'error';
  message: string;
};

function formatDateTimeLabel(value: string | null | undefined): string {
  if (!value) {
    return '';
  }

  const ms = parseServerDate(value);

  if (!Number.isFinite(ms)) {
    return '';
  }

  const date = new Date(ms);
  const pad = (part: number) => String(part).padStart(2, '0');

  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function EggsScreen() {
  const { signOut, token } = useAuth();
  const [worldKey, setWorldKey] = useState('normal');
  const [worlds, setWorlds] = useState<{ world_key: string; name: string }[]>([]);
  const [eggs, setEggs] = useState<EggListItem[]>([]);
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
      if (!selectedWorld) throw new Error('Você ainda não tem um mundo ativo para consultar ovos.');
      if (selectedWorld !== worldKey) setWorldKey(selectedWorld);
      const response = await api.getEggs(token, selectedWorld);

      setEggs(response.ovos);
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

  const nowMs = useNow(!loading && eggs.length > 0);
  const activeNow = Math.max(nowMs, fetchedAtMs);

  const readySignature = useMemo(() => {
    const readyIds: string[] = [];

    for (const egg of eggs) {
      if (egg.status !== 'incubating') {
        continue;
      }

      if (egg.pronto || getCountdownSeconds(egg.restante_segundos, fetchedAtMs, activeNow) === 0) {
        readyIds.push(`e${egg.id}`);
      }
    }

    return readyIds.join(',');
  }, [activeNow, eggs, fetchedAtMs]);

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

  const handleHatch = useCallback(
    async (egg: EggListItem) => {
      if (!token || busyKey) {
        return;
      }

      setBusyKey(`hatch-${egg.id}`);
      setFeedback(null);

      try {
        const response = await api.hatchEgg(token, egg.id);
        await load();
        setFeedback({
          tone: 'success',
          message: `${response.mensagem} ${response.dragon.name} entrou para a sua coleção.`,
        });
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

  return (
    <ScreenContainer
      eyebrow="CHOCADEIRA"
      title="Ovos"
      subtitle="Acompanhe a incubação e choque seus ovos quando estiverem prontos."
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
              onPress={() => { setWorldKey(world.world_key); }}>
              <Text style={styles.worldLabel}>{world.name}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {feedback ? <InlineMessage tone={feedback.tone} message={feedback.message} /> : null}

      {error ? <ErrorBanner message={error} onRetry={handleRetry} /> : null}

      {showInitialLoading ? (
        <LoadingState label="Carregando os ovos..." />
      ) : (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Seus ovos</Text>
            <Text style={styles.sectionCount}>
              {eggs.length} {eggs.length === 1 ? 'ovo' : 'ovos'}
            </Text>
          </View>
          {eggs.length === 0 ? (
            <EmptyState
              icon="🥚"
              title="Nenhum ovo por aqui"
              description="Quando uma reprodução for concluída, o ovo aparecerá nesta página."
            />
          ) : (
            eggs.map((egg) => {
              const incubating = egg.status === 'incubating';
              const remaining = incubating
                ? egg.pronto
                  ? 0
                  : getCountdownSeconds(egg.restante_segundos, fetchedAtMs, activeNow)
                : 0;
              const ready = incubating && remaining === 0;
              const progress = incubating
                ? getElapsedProgress(egg.iniciado_em, egg.termina_em, remaining)
                : 1;
              const hatchedLabel = formatDateTimeLabel(egg.chocou_em);

              return (
                <View key={egg.id} style={styles.card}>
                  <View style={styles.cardHeader}>
                    <DragonVisual element={egg.dragon.elemento} size={64} />
                    <View style={styles.cardInfo}>
                      <Text style={styles.eggName}>{egg.dragon.nome}</Text>
                      <Text style={[styles.eggRarity, { color: getRarityColor(egg.dragon.raridade) }]}>
                        {egg.dragon.raridade}
                      </Text>
                      <Text style={styles.eggElement}>{egg.dragon.elemento}</Text>
                    </View>
                  </View>
                  {incubating ? (
                    <>
                      <View style={styles.statusRow}>
                        <Text
                          style={[
                            styles.statusLabel,
                            ready ? styles.statusLabelReady : null,
                          ]}
                        >
                          {ready ? 'PRONTO PARA CHOCAR' : 'CHOCANDO'}
                        </Text>
                        {ready ? null : (
                          <Text style={styles.countdown}>{formatDuration(remaining)}</Text>
                        )}
                      </View>
                      <ProgressBar
                        value={progress}
                        height={6}
                        color={ready ? DragonColors.success : DragonColors.gold}
                      />
                      {ready ? (
                        <PrimaryButton
                          label="CHOCAR"
                          fullWidth
                          disabled={busyKey !== null}
                          loading={busyKey === `hatch-${egg.id}`}
                          onPress={() => {
                            void handleHatch(egg);
                          }}
                        />
                      ) : null}
                    </>
                  ) : (
                    <View style={styles.hatchedBox}>
                      <Text style={styles.hatchedLabel}>CHOCADO</Text>
                      {hatchedLabel ? (
                        <Text style={styles.hatchedDate}>Em {hatchedLabel}</Text>
                      ) : null}
                    </View>
                  )}
                </View>
              );
            })
          )}
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  worldRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  worldChip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: DragonColors.border, backgroundColor: DragonColors.surface },
  worldChipSelected: { borderColor: DragonColors.gold, backgroundColor: DragonColors.surfaceRaised },
  worldLabel: { color: DragonColors.text, fontSize: 13, fontWeight: '700' },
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
    gap: 2,
  },
  eggName: {
    color: DragonColors.text,
    fontSize: 17,
    fontWeight: '800',
  },
  eggRarity: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  eggElement: {
    color: DragonColors.textMuted,
    fontSize: 13,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  statusLabel: {
    color: DragonColors.goldSoft,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  statusLabelReady: {
    color: DragonColors.success,
  },
  countdown: {
    color: DragonColors.text,
    fontSize: 15,
    fontWeight: '800',
  },
  hatchedBox: {
    backgroundColor: DragonColors.surfaceRaised,
    borderColor: DragonColors.borderStrong,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 2,
  },
  hatchedLabel: {
    color: DragonColors.success,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  hatchedDate: {
    color: DragonColors.textMuted,
    fontSize: 13,
  },
});
