import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { DragonVisual } from '@/components/game/dragon-visual';
import { EmptyState, ErrorBanner, InlineMessage, LoadingState } from '@/components/game/feedback';
import { PrimaryButton } from '@/components/game/primary-button';
import { ProgressBar } from '@/components/game/progress-bar';
import { ScreenContainer } from '@/components/game/screen-container';
import { StatChip } from '@/components/game/stat-chip';
import { DragonColors, getRarityColor } from '@/constants/dragon-theme';
import { useAuth } from '@/context/auth-context';
import { api } from '@/lib/api';
import {
  DRAGON_EXPERIENCE_PER_LEVEL,
  dragonPower,
  formatNumber,
  splitElements,
} from '@/lib/game-logic';
import { getRequestErrorMessage, isUnauthorizedError } from '@/lib/http';
import type { OwnedDragon, PlayerResources } from '@/lib/types';

type Feedback = {
  tone: 'success' | 'error';
  message: string;
};

export default function HomeScreen() {
  const { signOut, token, player } = useAuth();
  const [dragons, setDragons] = useState<OwnedDragon[]>([]);
  const [resources, setResources] = useState<PlayerResources | null>(null);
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
      const [dragonsResponse, resourcesResponse] = await Promise.all([
        api.getMyDragons(token),
        api.getResources(token),
      ]);

      setDragons(dragonsResponse.dragons);
      setResources(resourcesResponse.resources);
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

  const handleTrain = useCallback(
    async (dragon: OwnedDragon) => {
      if (!token || busyKey) {
        return;
      }

      setBusyKey(`train-${dragon.ownership_id}`);
      setFeedback(null);

      try {
        const response = await api.trainDragon(token, dragon.ownership_id);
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

  const handleFeed = useCallback(
    async (dragon: OwnedDragon) => {
      if (!token || busyKey) {
        return;
      }

      setBusyKey(`feed-${dragon.ownership_id}`);
      setFeedback(null);

      try {
        const response = await api.feedDragon(token, dragon.ownership_id);
        await load();
        setFeedback({
          tone: 'success',
          message: `${response.mensagem} Comida restante: ${formatNumber(response.comidaRestante)}.`,
        });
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

  const showInitialLoading = loading && dragons.length === 0 && !error;

  return (
    <ScreenContainer
      eyebrow="PAINEL DO TREINADOR"
      title={player?.username ? `Olá, ${player.username}` : 'Seu painel'}
      subtitle={
        player
          ? `Treinador nível ${player.level} · Cuide da sua coleção e mantenha seus dragões fortes.`
          : 'Cuide da sua coleção e mantenha seus dragões fortes.'
      }
      right={
        <PrimaryButton
          label="SAIR"
          variant="secondary"
          size="sm"
          onPress={() => {
            void signOut();
          }}
        />
      }
      refreshing={refreshing}
      onRefresh={() => {
        void handleRefresh();
      }}
    >
      {resources ? (
        <View style={styles.statsRow}>
          <StatChip label="Ouro" value={formatNumber(resources.ouro)} accentColor={DragonColors.gold} />
          <StatChip label="Comida" value={formatNumber(resources.comida)} accentColor={DragonColors.success} />
          <StatChip label="Gemas" value={formatNumber(resources.gemas)} accentColor={DragonColors.info} />
        </View>
      ) : null}

      {feedback ? <InlineMessage tone={feedback.tone} message={feedback.message} /> : null}

      {error ? <ErrorBanner message={error} onRetry={handleRetry} /> : null}

      {showInitialLoading ? (
        <LoadingState label="Carregando sua coleção..." />
      ) : (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Minha coleção</Text>
            <Text style={styles.sectionCount}>
              {dragons.length} {dragons.length === 1 ? 'dragão' : 'dragões'}
            </Text>
          </View>
          <Text style={styles.sectionHint}>
            Treinar e alimentar concede +10 XP por ação. Alimentar custa 20 de comida.
          </Text>
          {dragons.length === 0 ? (
            <EmptyState
              title="Sua coleção está vazia"
              description="Novos dragões aparecem aqui assim que você os obtém ou choca um ovo."
            />
          ) : (
            dragons.map((dragon) => {
              const busy = busyKey !== null;
              const training = busyKey === `train-${dragon.ownership_id}`;
              const feeding = busyKey === `feed-${dragon.ownership_id}`;
              const elements = splitElements(dragon.primary_element, dragon.elements).join(' · ');

              return (
                <View key={dragon.ownership_id} style={styles.card}>
                  <View style={styles.cardHeader}>
                    <DragonVisual element={dragon.primary_element} size={72} />
                    <View style={styles.cardInfo}>
                      <Text style={styles.dragonName}>{dragon.name}</Text>
                      <Text style={[styles.dragonRarity, { color: getRarityColor(dragon.rarity) }]}>
                        {dragon.rarity}
                      </Text>
                      <Text style={styles.dragonElements}>{elements}</Text>
                    </View>
                  </View>
                  <View style={styles.metaRow}>
                    <Text style={styles.metaText}>Nível {dragon.level}</Text>
                    <Text style={styles.metaText}>
                      Poder {formatNumber(dragonPower(dragon.base_power, dragon.level))}
                    </Text>
                  </View>
                  {dragon.description ? (
                    <Text style={styles.dragonDescription}>{dragon.description}</Text>
                  ) : null}
                  <View style={styles.xpBlock}>
                    <View style={styles.xpHeader}>
                      <Text style={styles.xpLabel}>EXPERIÊNCIA</Text>
                      <Text style={styles.xpValue}>
                        {dragon.experience}/{DRAGON_EXPERIENCE_PER_LEVEL} XP
                      </Text>
                    </View>
                    <ProgressBar value={dragon.experience / DRAGON_EXPERIENCE_PER_LEVEL} height={6} />
                  </View>
                  <View style={styles.actionsRow}>
                    <View style={styles.actionButton}>
                      <PrimaryButton
                        label="TREINAR"
                        variant="primary"
                        size="sm"
                        fullWidth
                        disabled={busy}
                        loading={training}
                        onPress={() => {
                          void handleTrain(dragon);
                        }}
                      />
                    </View>
                    <View style={styles.actionButton}>
                      <PrimaryButton
                        label="ALIMENTAR"
                        variant="secondary"
                        size="sm"
                        fullWidth
                        disabled={busy}
                        loading={feeding}
                        onPress={() => {
                          void handleFeed(dragon);
                        }}
                      />
                    </View>
                  </View>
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
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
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
  sectionHint: {
    color: DragonColors.textMuted,
    fontSize: 13,
    lineHeight: 18,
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
  dragonName: {
    color: DragonColors.text,
    fontSize: 18,
    fontWeight: '800',
  },
  dragonRarity: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  dragonElements: {
    color: DragonColors.textMuted,
    fontSize: 13,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  metaText: {
    color: DragonColors.goldSoft,
    fontSize: 14,
    fontWeight: '700',
  },
  dragonDescription: {
    color: DragonColors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  xpBlock: {
    gap: 6,
  },
  xpHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  xpLabel: {
    color: DragonColors.textDim,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  xpValue: {
    color: DragonColors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  actionButton: {
    flex: 1,
  },
});
