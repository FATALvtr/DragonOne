import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';

type Dragon = {
  id: number;
  name: string;
  element: string;
  rarity: string;
  description: string;
  base_power: number;
};

const API_URL = 'http://localhost:3000/api/dragons';

const ELEMENTS: Record<string, { icon: string; color: string }> = {
  Fogo: { icon: '🔥', color: '#F07839' },
  Água: { icon: '💧', color: '#42A5F5' },
  Terra: { icon: '🌿', color: '#8BC34A' },
  Elétrico: { icon: '⚡', color: '#FFD54F' },
};

export default function HomeScreen() {
  const [dragons, setDragons] = useState<Dragon[]>([]);
  const [selected, setSelected] = useState<Dragon | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDragons = useCallback(async () => {
    try {
      setError('');
      const response = await fetch(API_URL);

      if (!response.ok) {
        throw new Error(`Servidor respondeu ${response.status}`);
      }

      const data = await response.json();
      setDragons(data.dragons);

      setSelected((current) => {
        if (current) {
          return data.dragons.find(
            (dragon: Dragon) => dragon.id === current.id
          ) ?? data.dragons[0] ?? null;
        }
        return data.dragons[0] ?? null;
      });
    } catch {
      setError('Não foi possível conectar ao servidor Dragon One.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDragons();
  }, [loadDragons]);

  const selectedElement = selected
    ? ELEMENTS[selected.element] ?? { icon: '🐉', color: '#D6B46A' }
    : { icon: '🐉', color: '#D6B46A' };

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.logo}>DRAGON ONE</Text>
            <Text style={styles.subtitle}>SEU MUNDO. SEUS DRAGÕES.</Text>
          </View>

          <View style={styles.playerBadge}>
            <Text style={styles.playerIcon}>👑</Text>
            <Text style={styles.playerLevel}>NÍVEL 1</Text>
          </View>
        </View>

        <View style={styles.resources}>
          <View style={styles.resource}>
            <Text style={styles.resourceIcon}>🪙</Text>
            <Text style={styles.resourceValue}>1.000</Text>
            <Text style={styles.resourceName}>OURO</Text>
          </View>
          <View style={styles.resource}>
            <Text style={styles.resourceIcon}>💎</Text>
            <Text style={styles.resourceValue}>50</Text>
            <Text style={styles.resourceName}>GEMAS</Text>
          </View>
          <View style={styles.resource}>
            <Text style={styles.resourceIcon}>🍖</Text>
            <Text style={styles.resourceValue}>500</Text>
            <Text style={styles.resourceName}>COMIDA</Text>
          </View>
        </View>

        <View style={styles.island}>
          <View style={styles.islandTop}>
            <View>
              <Text style={styles.sectionEyebrow}>SEU TERRITÓRIO</Text>
              <Text style={styles.islandTitle}>Ilha Principal</Text>
            </View>
            <View style={styles.onlineBadge}>
              <View style={styles.onlineDot} />
              <Text style={styles.onlineText}>MUNDO ATIVO</Text>
            </View>
          </View>

          <View style={styles.scene}>
            <Text style={styles.cloud}>☁️</Text>
            <Text style={styles.sceneDragon}>
              {selected ? selectedElement.icon : '🐉'}
            </Text>
            <View style={styles.scenePlatform}>
              <Text style={styles.platformText}>✦ ILHA DOS DRAGÕES ✦</Text>
            </View>
            <Text style={styles.sceneHint}>
              {selected ? selected.name : 'Seu primeiro dragão espera por você'}
            </Text>
          </View>

          {selected ? (
            <View style={styles.dragonDetails}>
              <View style={styles.dragonHeading}>
                <View style={styles.dragonIdentity}>
                  <Text style={styles.dragonName}>{selected.name}</Text>
                  <Text style={styles.dragonDescription}>
                    {selected.description}
                  </Text>
                </View>
                <View
                  style={[
                    styles.elementBadge,
                    { borderColor: selectedElement.color },
                  ]}
                >
                  <Text style={styles.elementText}>
                    {selectedElement.icon} {selected.element}
                  </Text>
                </View>
              </View>

              <View style={styles.stats}>
                <View style={styles.stat}>
                  <Text style={styles.statLabel}>RARIDADE</Text>
                  <Text style={styles.statValue}>{selected.rarity}</Text>
                </View>
                <View style={styles.stat}>
                  <Text style={styles.statLabel}>PODER BASE</Text>
                  <Text style={styles.statValue}>{selected.base_power}</Text>
                </View>
                <View style={styles.stat}>
                  <Text style={styles.statLabel}>NÍVEL</Text>
                  <Text style={styles.statValue}>1</Text>
                </View>
              </View>
            </View>
          ) : (
            <Text style={styles.emptyText}>
              Selecione um dragão para conhecer sua ilha.
            </Text>
          )}
        </View>

        <View style={styles.collectionHeader}>
          <View>
            <Text style={styles.sectionEyebrow}>SEUS COMPANHEIROS</Text>
            <Text style={styles.collectionTitle}>Coleção de dragões</Text>
          </View>
          <Text style={styles.collectionCount}>
            {dragons.length} DRAGÕES
          </Text>
        </View>

        {loading ? (
          <ActivityIndicator color="#F5A623" size="large" />
        ) : error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable style={styles.retryButton} onPress={loadDragons}>
              <Text style={styles.retryText}>TENTAR NOVAMENTE</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.dragonGrid}>
            {dragons.map((dragon) => {
              const element = ELEMENTS[dragon.element] ?? {
                icon: '🐉',
                color: '#D6B46A',
              };
              const active = selected?.id === dragon.id;

              return (
                <Pressable
                  key={dragon.id}
                  onPress={() => setSelected(dragon)}
                  style={[
                    styles.dragonCard,
                    active && styles.dragonCardActive,
                  ]}
                >
                  <Text style={styles.cardIcon}>{element.icon}</Text>
                  <Text style={styles.cardName}>{dragon.name}</Text>
                  <Text style={styles.cardElement}>{dragon.element}</Text>
                  <Text style={styles.cardPower}>
                    PODER {dragon.base_power}
                  </Text>
                  {active && <Text style={styles.selectedLabel}>SELECIONADO</Text>}
                </Pressable>
              );
            })}
          </View>
        )}

        <View style={styles.footer}>
          <Text style={styles.footerTitle}>DRAGON ONE</Text>
          <Text style={styles.footerText}>
            Construa. Evolua. Domine os elementos.
          </Text>
          <Text style={styles.connection}>
            ● API {error ? 'DESCONECTADA' : loading ? 'CONECTANDO...' : 'CONECTADA'}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#101820',
  },
  content: {
    width: '100%',
    maxWidth: 1000,
    alignSelf: 'center',
    padding: 22,
    paddingTop: Platform.OS === 'web' ? 30 : 22,
    paddingBottom: 50,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  logo: {
    color: '#F5A623',
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 2,
  },
  subtitle: {
    color: '#82909A',
    fontSize: 10,
    letterSpacing: 2,
    marginTop: 4,
  },
  playerBadge: {
    backgroundColor: '#202D36',
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
  },
  playerIcon: { fontSize: 20 },
  playerLevel: {
    color: '#F5A623',
    fontSize: 10,
    fontWeight: 'bold',
    marginTop: 3,
  },
  resources: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 25,
  },
  resource: {
    flex: 1,
    backgroundColor: '#1B2832',
    padding: 12,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#293943',
  },
  resourceIcon: { fontSize: 21 },
  resourceValue: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 17,
    marginTop: 5,
  },
  resourceName: {
    color: '#82909A',
    fontSize: 9,
    marginTop: 3,
    letterSpacing: 1,
  },
  island: {
    backgroundColor: '#1B2B31',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#344C4C',
    padding: 18,
    marginBottom: 30,
  },
  islandTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionEyebrow: {
    color: '#F5A623',
    fontSize: 10,
    letterSpacing: 2,
    fontWeight: 'bold',
  },
  islandTitle: {
    color: '#FFFFFF',
    fontSize: 23,
    fontWeight: 'bold',
    marginTop: 5,
  },
  onlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  onlineDot: {
    width: 7,
    height: 7,
    borderRadius: 5,
    backgroundColor: '#68D391',
  },
  onlineText: {
    color: '#68D391',
    fontSize: 9,
    fontWeight: 'bold',
  },
  scene: {
    height: 240,
    marginTop: 18,
    borderRadius: 15,
    backgroundColor: '#294B50',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  cloud: {
    position: 'absolute',
    top: 15,
    right: 28,
    fontSize: 32,
  },
  sceneDragon: {
    fontSize: 100,
    marginTop: -12,
  },
  scenePlatform: {
    backgroundColor: '#315F48',
    borderRadius: 100,
    width: '72%',
    padding: 12,
    alignItems: 'center',
    marginTop: -10,
  },
  platformText: {
    color: '#D9E8C6',
    fontWeight: 'bold',
    fontSize: 10,
    letterSpacing: 2,
  },
  sceneHint: {
    color: '#D5E4DE',
    marginTop: 12,
    fontSize: 12,
    fontWeight: 'bold',
  },
  dragonDetails: {
    marginTop: 20,
  },
  dragonHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  dragonIdentity: { flex: 1 },
  dragonName: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: 'bold',
  },
  dragonDescription: {
    color: '#A8B6BB',
    fontSize: 12,
    marginTop: 5,
  },
  elementBadge: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 8,
  },
  elementText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: 'bold',
  },
  stats: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 20,
  },
  stat: {
    flex: 1,
    backgroundColor: '#25373C',
    padding: 12,
    borderRadius: 10,
  },
  statLabel: {
    color: '#91A5A5',
    fontSize: 9,
    letterSpacing: 1,
  },
  statValue: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
    marginTop: 7,
  },
  emptyText: {
    color: '#A8B6BB',
    marginTop: 20,
    textAlign: 'center',
  },
  collectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: 16,
  },
  collectionTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: 'bold',
    marginTop: 5,
  },
  collectionCount: {
    color: '#F5A623',
    fontSize: 10,
    fontWeight: 'bold',
  },
  dragonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  dragonCard: {
    width: '48%',
    flexGrow: 1,
    flexBasis: '40%',
    backgroundColor: '#1B2832',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#293943',
    padding: 15,
    alignItems: 'center',
  },
  dragonCardActive: {
    borderColor: '#F5A623',
    backgroundColor: '#29343A',
  },
  cardIcon: { fontSize: 40, marginBottom: 8 },
  cardName: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 13,
    textAlign: 'center',
  },
  cardElement: {
    color: '#A8B6BB',
    fontSize: 11,
    marginTop: 5,
  },
  cardPower: {
    color: '#F5A623',
    fontSize: 10,
    fontWeight: 'bold',
    marginTop: 10,
  },
  selectedLabel: {
    color: '#68D391',
    fontSize: 9,
    fontWeight: 'bold',
    marginTop: 8,
  },
  errorBox: {
    backgroundColor: '#38272A',
    borderRadius: 12,
    padding: 18,
    alignItems: 'center',
  },
  errorText: {
    color: '#FFB4AB',
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: '#F5A623',
    padding: 12,
    borderRadius: 8,
    marginTop: 15,
  },
  retryText: {
    color: '#101820',
    fontWeight: 'bold',
    fontSize: 11,
  },
  footer: {
    alignItems: 'center',
    marginTop: 35,
    borderTopWidth: 1,
    borderTopColor: '#293943',
    paddingTop: 22,
  },
  footerTitle: {
    color: '#F5A623',
    fontWeight: '900',
    letterSpacing: 3,
    fontSize: 14,
  },
  footerText: {
    color: '#82909A',
    fontSize: 11,
    marginTop: 7,
  },
  connection: {
    color: '#68D391',
    fontSize: 10,
    fontWeight: 'bold',
    marginTop: 16,
  },
});
