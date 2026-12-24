import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { DragonVisual } from '@/components/game/dragon-visual';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/game/feedback';
import { ScreenContainer } from '@/components/game/screen-container';
import { DragonColors } from '@/constants/dragon-theme';
import { useAuth } from '@/context/auth-context';
import { api } from '@/lib/api';
import { getRequestErrorMessage, isUnauthorizedError } from '@/lib/http';
import type { DragonEncyclopediaResponse } from '@/lib/types';

export default function DragonEncyclopediaScreen() {
  const { token, signOut } = useAuth();
  const [catalog, setCatalog] = useState<DragonEncyclopediaResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      setCatalog(await api.getDragonEncyclopedia(token, 'normal'));
      setError(null);
    } catch (caught) {
      const message = getRequestErrorMessage(caught);
      if (isUnauthorizedError(caught)) void signOut();
      setError(message);
    } finally { setLoading(false); }
  }, [signOut, token]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  return (
    <ScreenContainer eyebrow="CATÁLOGO DO MUNDO NORMAL" title="Dragopédia" subtitle="Acompanhe as espécies disponíveis e as que você já descobriu.">
      {loading ? <LoadingState label="Carregando catálogo..." /> : null}
      {error ? <ErrorBanner message={error} onRetry={() => { void load(); }} /> : null}
      {!loading && catalog ? (
        <View style={styles.content}>
          <Text style={styles.summary}>{catalog.discovered} de {catalog.total} descobertos</Text>
          {catalog.dragons.length === 0 ? <EmptyState title="Catálogo vazio" description="As espécies deste mundo ainda não foram configuradas." /> : null}
          {catalog.dragons.map(dragon => (
            <View key={dragon.id} style={styles.card}>
              <DragonVisual element={dragon.elements[0] ?? 'unknown'} size={64} />
              <View style={styles.details}>
                <Text style={styles.name}>{dragon.name}</Text>
                <Text style={dragon.discovered ? styles.discovered : styles.undiscovered}>
                  {dragon.discovered ? 'DESCOBERTO' : 'AINDA NÃO DESCOBERTO'}
                </Text>
                <Text style={styles.meta}>{dragon.elements.join(' · ')} · {dragon.rarity}</Text>
                {dragon.class_key ? <Text style={styles.meta}>Classe: {dragon.class_key}</Text> : null}
                {dragon.description ? <Text style={styles.description}>{dragon.description}</Text> : null}
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingBottom: 24 },
  summary: { color: DragonColors.goldSoft, fontSize: 15, fontWeight: '800' },
  card: { flexDirection: 'row', gap: 14, alignItems: 'center', padding: 14, borderColor: DragonColors.border, borderWidth: 1, borderRadius: 16, backgroundColor: DragonColors.surface },
  details: { flex: 1, gap: 4 },
  name: { color: DragonColors.text, fontSize: 17, fontWeight: '800' },
  discovered: { color: DragonColors.success, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  undiscovered: { color: DragonColors.textMuted, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  meta: { color: DragonColors.goldSoft, fontSize: 12 },
  description: { color: DragonColors.textMuted, fontSize: 13, lineHeight: 18, marginTop: 4 },
});
