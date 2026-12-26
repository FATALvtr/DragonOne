import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { ErrorBanner, InlineMessage, LoadingState } from '@/components/game/feedback';
import { PrimaryButton } from '@/components/game/primary-button';
import { ScreenContainer } from '@/components/game/screen-container';
import { DragonColors } from '@/constants/dragon-theme';
import { useAuth } from '@/context/auth-context';
import { api } from '@/lib/api';
import { createOperationKey } from '@/lib/dragon-one-api';
import { getRequestErrorMessage } from '@/lib/http';
import type { AdminWorld, AdminBreedingRecipe, AdminEvolutionRule, WorldBuildingCatalogResponse, WorldDragonCatalogEntry, SaveWorldDragonInput } from '@/lib/types';

export default function AdminWorldScreen() {
  const { token } = useAuth();
  const [catalog, setCatalog] = useState<WorldBuildingCatalogResponse['buildings']>([]);
  const [dragonCatalog, setDragonCatalog] = useState<WorldDragonCatalogEntry[]>([]);
  const [breedingRecipes, setBreedingRecipes] = useState<AdminBreedingRecipe[]>([]);
  const [evolutionRules, setEvolutionRules] = useState<AdminEvolutionRule[]>([]);
  const [evolutionRuleKey, setEvolutionRuleKey] = useState('');
  const [evolutionConfig, setEvolutionConfig] = useState('');
  const [recipeWorldKey, setRecipeWorldKey] = useState('normal');
  const [recipeKey, setRecipeKey] = useState('');
  const [recipeConfig, setRecipeConfig] = useState('');
  const [dragonId, setDragonId] = useState('');
  const [dragonConfig, setDragonConfig] = useState('');
  const [worlds, setWorlds] = useState<AdminWorld[]>([]);
  const [worldConfig, setWorldConfig] = useState('');
  const [buildingKey, setBuildingKey] = useState('');
  const [category, setCategory] = useState('');
  const [buildingConfig, setBuildingConfig] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [newWorldKey, setNewWorldKey] = useState('');
  const [newWorldName, setNewWorldName] = useState('');
  const [newWorldState, setNewWorldState] = useState('');
  const [newWorldConfig, setNewWorldConfig] = useState('');
  const [progressWorldKey, setProgressWorldKey] = useState('');
  const [progressPlayerId, setProgressPlayerId] = useState('');
  const [progressState, setProgressState] = useState('');
  const [progressIslandName, setProgressIslandName] = useState('');
  const [progressJson, setProgressJson] = useState('');
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const permissions = await api.getAdminPermissions(token);
      const hasWorldPermission = permissions.roles.includes('principal_admin') ||
        permissions.permissions['principal_admin']?.includes('*') === true;
      setAuthorized(hasWorldPermission);
      if (!hasWorldPermission) return;
      const [catalogResponse, dragonResponse, worldResponse, adminWorlds, recipesResponse, evolutionResponse] = await Promise.all([
        api.getWorldBuildingCatalog(token, 'normal'),
        api.getWorldDragonCatalog(token, 'normal'),
        api.getWorld(token, 'normal'),
        api.getAdminWorlds(token),
        api.getAdminBreedingRecipes(token, recipeWorldKey),
        api.getAdminEvolutionRules(token, recipeWorldKey),
      ]);
      setCatalog(catalogResponse.buildings);
      setDragonCatalog(dragonResponse.dragons);
      setWorlds(adminWorlds.worlds);
      setBreedingRecipes(recipesResponse.recipes);
      setEvolutionRules(evolutionResponse.rules);
      setWorldConfig(JSON.stringify(worldResponse.world.config, null, 2));
    } catch (error) {
      setAuthorized(false);
      setFeedback({ tone: 'error', message: getRequestErrorMessage(error) });
    } finally {
      setLoading(false);
    }
  }, [recipeWorldKey, token]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const saveSettings = useCallback(async () => {
    if (!token) return;
    setBusy(true);
    setFeedback(null);
    try {
      const config: unknown = JSON.parse(worldConfig);
      if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('A configuração precisa ser um objeto JSON.');
      await api.saveWorldSettings(token, 'normal', config as Record<string, unknown>, createOperationKey());
      setFeedback({ tone: 'success', message: 'Configuração do mundo salva.' });
      await load();
    } catch (error) {
      setFeedback({ tone: 'error', message: error instanceof Error ? error.message : getRequestErrorMessage(error) });
    } finally {
      setBusy(false);
    }
  }, [load, token, worldConfig]);

  const createWorld = useCallback(async () => {
    if (!token) return;
    setBusy(true);
    setFeedback(null);
    try {
      const config: unknown = JSON.parse(newWorldConfig);
      if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('A configuração precisa ser um objeto JSON.');
      await api.createWorld(token, {
        worldKey: newWorldKey.trim(), name: newWorldName.trim(), availability: newWorldState,
        config: config as Record<string, unknown>,
      }, createOperationKey());
      setFeedback({ tone: 'success', message: 'Mundo criado.' });
      setNewWorldKey(''); setNewWorldName(''); setNewWorldState(''); setNewWorldConfig('');
      await load();
    } catch (error) {
      setFeedback({ tone: 'error', message: error instanceof Error ? error.message : getRequestErrorMessage(error) });
    } finally { setBusy(false); }
  }, [load, newWorldConfig, newWorldKey, newWorldName, newWorldState, token]);

  const openWorld = useCallback(async (worldKey: string) => {
    if (!token) return;
    setBusy(true); setFeedback(null);
    try {
      await api.setWorldAvailability(token, worldKey, 'active', createOperationKey());
      setFeedback({ tone: 'success', message: 'Mundo disponível; o progresso de cada jogador ainda precisa ser liberado.' });
      await load();
    } catch (error) { setFeedback({ tone: 'error', message: getRequestErrorMessage(error) }); }
    finally { setBusy(false); }
  }, [load, token]);

  const updatePlayerProgress = useCallback(async () => {
    if (!token) return;
    setBusy(true); setFeedback(null);
    try {
      const playerId = Number(progressPlayerId);
      const progress: unknown = JSON.parse(progressJson);
      if (!Number.isSafeInteger(playerId) || playerId <= 0 || !progress || typeof progress !== 'object' || Array.isArray(progress)) {
        throw new Error('Informe ID de jogador válido e progresso como objeto JSON.');
      }
      await api.setPlayerWorldProgress(token, progressWorldKey.trim(), playerId, {
        state: progressState, progress: progress as Record<string, unknown>,
        ...(progressIslandName.trim() ? { islandName: progressIslandName.trim() } : {}),
      }, createOperationKey());
      setFeedback({ tone: 'success', message: 'Progresso do jogador atualizado.' });
      await load();
    } catch (error) {
      setFeedback({ tone: 'error', message: error instanceof Error ? error.message : getRequestErrorMessage(error) });
    } finally { setBusy(false); }
  }, [load, progressIslandName, progressJson, progressPlayerId, progressState, progressWorldKey, token]);

  const saveBuilding = useCallback(async () => {
    if (!token) return;
    setBusy(true);
    setFeedback(null);
    try {
      const config: unknown = JSON.parse(buildingConfig);
      if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('A configuração do edifício precisa ser um objeto JSON.');
      await api.saveWorldBuilding(token, 'normal', buildingKey.trim(), {
        category: category.trim(), config: config as Record<string, unknown>, enabled,
      }, createOperationKey());
      setFeedback({ tone: 'success', message: 'Edifício salvo no catálogo.' });
      await load();
    } catch (error) {
      setFeedback({ tone: 'error', message: error instanceof Error ? error.message : getRequestErrorMessage(error) });
    } finally {
      setBusy(false);
    }
  }, [buildingConfig, buildingKey, category, enabled, load, token]);

  const saveDragon = useCallback(async () => {
    if (!token) return;
    setBusy(true); setFeedback(null);
    try {
      const id = Number(dragonId);
      const config: unknown = JSON.parse(dragonConfig);
      if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('A configuração precisa ser um objeto JSON.');
      if (dragonId.trim()) {
        if (!Number.isSafeInteger(id) || id < 1) throw new Error('ID de espécie inválido.');
        await api.saveWorldDragon(token, 'normal', id, config as SaveWorldDragonInput, createOperationKey());
        setFeedback({ tone: 'success', message: 'Espécie salva no catálogo do Mundo Normal.' });
      } else {
        await api.createWorldDragon(token, 'normal', config as SaveWorldDragonInput, createOperationKey());
        setFeedback({ tone: 'success', message: 'Nova espécie criada no catálogo do Mundo Normal.' });
      }
      await load();
    } catch (error) { setFeedback({ tone: 'error', message: error instanceof Error ? error.message : getRequestErrorMessage(error) }); }
    finally { setBusy(false); }
  }, [dragonConfig, dragonId, load, token]);

  const saveRecipe = useCallback(async () => {
    if (!token) return;
    setBusy(true); setFeedback(null);
    try {
      const config: unknown = JSON.parse(recipeConfig);
      if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('A receita precisa ser um objeto JSON completo.');
      await api.saveAdminBreedingRecipe(token, recipeWorldKey.trim(), recipeKey.trim(), config as {
        parent1DragonId: number; parent2DragonId: number; breedingSeconds: number; incubationSeconds: number;
        enabled: boolean; results: { dragonId: number; weight: number; enabled: boolean }[];
      }, createOperationKey());
      setFeedback({ tone: 'success', message: 'Receita salva no mundo selecionado.' });
      await load();
    } catch (error) { setFeedback({ tone: 'error', message: error instanceof Error ? error.message : getRequestErrorMessage(error) }); }
    finally { setBusy(false); }
  }, [load, recipeConfig, recipeKey, recipeWorldKey, token]);

  const saveEvolutionRule = useCallback(async () => {
    if (!token) return;
    setBusy(true); setFeedback(null);
    try {
      const config: unknown = JSON.parse(evolutionConfig);
      if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('A regra precisa ser um objeto JSON completo.');
      await api.saveAdminEvolutionRule(token, recipeWorldKey.trim(), evolutionRuleKey.trim(), config as Record<string, unknown>, createOperationKey());
      setFeedback({ tone: 'success', message: 'Regra de evolução salva no mundo selecionado.' });
      await load();
    } catch (error) { setFeedback({ tone: 'error', message: error instanceof Error ? error.message : getRequestErrorMessage(error) }); }
    finally { setBusy(false); }
  }, [evolutionConfig, evolutionRuleKey, load, recipeWorldKey, token]);

  return (
    <ScreenContainer eyebrow="ADMINISTRAÇÃO" title="Mundos e catálogo" subtitle="Configure o conteúdo sem definir custos ou regras globais por código.">
      {feedback ? <InlineMessage tone={feedback.tone} message={feedback.message} /> : null}
      {loading ? <LoadingState label="Carregando permissões e configurações..." /> : null}
      {!loading && authorized === false ? (
        <ErrorBanner message="Acesso restrito a administradores principais." onRetry={() => { void load(); }} />
      ) : null}
      {!loading && authorized ? (
        <View style={styles.content}>
          <View style={styles.section}>
            <Text style={styles.heading}>Receitas de reproduÃ§Ã£o por mundo</Text>
            <TextInput accessibilityLabel="Mundo das receitas" placeholder="Chave do mundo" placeholderTextColor={DragonColors.textMuted}
              value={recipeWorldKey} onChangeText={setRecipeWorldKey} style={styles.input} autoCapitalize="none" />
            <PrimaryButton label="CARREGAR RECEITAS DO MUNDO" variant="secondary" onPress={() => { void load(); }} loading={busy} disabled={busy || !recipeWorldKey.trim()} />
            <TextInput accessibilityLabel="Chave da receita" placeholder="Chave estÃ¡vel da receita" placeholderTextColor={DragonColors.textMuted}
              value={recipeKey} onChangeText={setRecipeKey} style={styles.input} autoCapitalize="none" />
            <TextInput accessibilityLabel="ConfiguraÃ§Ã£o JSON da receita" placeholder="JSON com pais, tempos e resultados explÃ­citos"
              placeholderTextColor={DragonColors.textMuted} multiline autoCapitalize="none" value={recipeConfig}
              onChangeText={setRecipeConfig} style={styles.editor} />
            <PrimaryButton label="SALVAR RECEITA" onPress={() => { void saveRecipe(); }} loading={busy}
              disabled={busy || !recipeWorldKey.trim() || !recipeKey.trim() || !recipeConfig.trim()} />
            {breedingRecipes.map(item => (
              <View key={item.recipe_key} style={styles.catalogCard}>
                <Text style={styles.catalogTitle}>{item.recipe_key}</Text>
                <Text style={styles.hint}>{item.enabled ? 'ativa' : 'desativada'} Â· {item.results.length} resultado(s)</Text>
                <PrimaryButton label="EDITAR" variant="secondary" size="sm" onPress={() => {
                  setRecipeKey(item.recipe_key);
                  setRecipeConfig(JSON.stringify({ parent1DragonId: item.parent1_dragon_id, parent2DragonId: item.parent2_dragon_id,
                    breedingSeconds: item.breeding_seconds, incubationSeconds: item.incubation_seconds, enabled: Boolean(item.enabled),
                    results: item.results.map(result => ({ dragonId: result.dragonId, weight: result.weight, enabled: Boolean(result.enabled) })) }, null, 2));
                }} />
              </View>
            ))}
          </View>

          <View style={styles.section}>
            <Text style={styles.heading}>EvoluÃ§Ã£o configurada por mundo</Text>
            <Text style={styles.hint}>Informe explicitamente espÃ©cies, nÃ­vel, experiÃªncia, custo e requisitos. Nenhum parÃ¢metro de jogo Ã© presumido.</Text>
            <TextInput accessibilityLabel="Chave da regra de evoluÃ§Ã£o" placeholder="Chave da regra" placeholderTextColor={DragonColors.textMuted}
              value={evolutionRuleKey} onChangeText={setEvolutionRuleKey} style={styles.input} autoCapitalize="none" />
            <TextInput accessibilityLabel="ConfiguraÃ§Ã£o JSON da evoluÃ§Ã£o" placeholder="JSON completo da regra de evoluÃ§Ã£o"
              placeholderTextColor={DragonColors.textMuted} multiline autoCapitalize="none" value={evolutionConfig}
              onChangeText={setEvolutionConfig} style={styles.editor} />
            <PrimaryButton label="SALVAR EVOLUÃ‡ÃƒO" onPress={() => { void saveEvolutionRule(); }} loading={busy}
              disabled={busy || !evolutionRuleKey.trim() || !evolutionConfig.trim()} />
            {evolutionRules.map(item => (
              <View key={item.rule_key} style={styles.catalogCard}>
                <Text style={styles.catalogTitle}>{item.rule_key}</Text>
                <Text style={styles.hint}>EspÃ©cie {item.input_dragon_id} â†’ {item.output_dragon_id} Â· {item.enabled ? 'ativa' : 'desativada'}</Text>
                <PrimaryButton label="EDITAR" variant="secondary" size="sm" onPress={() => {
                  setEvolutionRuleKey(item.rule_key);
                  setEvolutionConfig(JSON.stringify({ inputDragonId: item.input_dragon_id, outputDragonId: item.output_dragon_id,
                    minLevel: item.min_level, minExperience: item.min_experience, resultLevel: item.result_level,
                    resultExperience: item.result_experience, cost: item.cost, requirements: item.requirements,
                    enabled: Boolean(item.enabled) }, null, 2));
                }} />
              </View>
            ))}
          </View>

          <View style={styles.section}>
            <Text style={styles.heading}>Mundos</Text>
            {worlds.map(world => (
              <View key={world.world_key} style={styles.catalogCard}>
                <Text style={styles.catalogTitle}>{world.name}</Text>
                <Text style={styles.hint}>{world.world_key} · {world.availability}</Text>
                {world.availability !== 'active' ? (
                  <PrimaryButton label="TORNAR DISPONÍVEL" variant="secondary" size="sm" disabled={busy} onPress={() => { void openWorld(world.world_key); }} />
                ) : null}
              </View>
            ))}
            <Text style={styles.subheading}>Cadastrar mundo</Text>
            <TextInput accessibilityLabel="Chave do mundo" placeholder="Chave" placeholderTextColor={DragonColors.textMuted} value={newWorldKey} onChangeText={setNewWorldKey} style={styles.input} autoCapitalize="none" />
            <TextInput accessibilityLabel="Nome do mundo" placeholder="Nome" placeholderTextColor={DragonColors.textMuted} value={newWorldName} onChangeText={setNewWorldName} style={styles.input} />
            <TextInput accessibilityLabel="Estado do mundo" placeholder="active, locked, temporarily_unavailable ou future" placeholderTextColor={DragonColors.textMuted} value={newWorldState} onChangeText={setNewWorldState} style={styles.input} autoCapitalize="none" />
            <TextInput accessibilityLabel="Configuração JSON do novo mundo" placeholder="Configuração JSON" placeholderTextColor={DragonColors.textMuted} multiline autoCapitalize="none" value={newWorldConfig} onChangeText={setNewWorldConfig} style={styles.editor} />
            <PrimaryButton label="CRIAR MUNDO" onPress={() => { void createWorld(); }} loading={busy} disabled={busy || !newWorldKey.trim() || !newWorldName.trim() || !newWorldState.trim()} />
            <Text style={styles.subheading}>Progresso individual</Text>
            <TextInput accessibilityLabel="Chave do mundo para progresso" placeholder="Chave do mundo" placeholderTextColor={DragonColors.textMuted} value={progressWorldKey} onChangeText={setProgressWorldKey} style={styles.input} autoCapitalize="none" />
            <TextInput accessibilityLabel="ID do jogador" placeholder="ID do jogador" placeholderTextColor={DragonColors.textMuted} keyboardType="number-pad" value={progressPlayerId} onChangeText={setProgressPlayerId} style={styles.input} />
            <TextInput accessibilityLabel="Estado individual do mundo" placeholder="Estado: active, locked, temporarily_unavailable ou future" placeholderTextColor={DragonColors.textMuted} value={progressState} onChangeText={setProgressState} style={styles.input} autoCapitalize="none" />
            <TextInput accessibilityLabel="Nome opcional da ilha inicial" placeholder="Nome da ilha inicial (se necessário)" placeholderTextColor={DragonColors.textMuted} value={progressIslandName} onChangeText={setProgressIslandName} style={styles.input} />
            <TextInput accessibilityLabel="Dados JSON de progresso" placeholder="Progresso JSON" placeholderTextColor={DragonColors.textMuted} multiline autoCapitalize="none" value={progressJson} onChangeText={setProgressJson} style={styles.editor} />
            <PrimaryButton label="SALVAR PROGRESSO" onPress={() => { void updatePlayerProgress(); }} loading={busy} disabled={busy || !progressWorldKey.trim() || !progressState.trim()} />
          </View>

          <View style={styles.section}>
            <Text style={styles.heading}>Configuração do Mundo Normal</Text>
            <Text style={styles.hint}>JSON atual do mundo. Dimensões e outros parâmetros permanecem sob configuração do proprietário.</Text>
            <TextInput
              accessibilityLabel="Configuração JSON do mundo"
              multiline
              autoCapitalize="none"
              value={worldConfig}
              onChangeText={setWorldConfig}
              style={styles.editor}
            />
            <PrimaryButton label="SALVAR MUNDO" onPress={() => { void saveSettings(); }} loading={busy} disabled={busy} />
          </View>

          <View style={styles.section}>
            <Text style={styles.heading}>Adicionar ou editar edifício</Text>
            <TextInput accessibilityLabel="Chave do edifício" placeholder="Chave" placeholderTextColor={DragonColors.textMuted} value={buildingKey} onChangeText={setBuildingKey} style={styles.input} autoCapitalize="none" />
            <TextInput accessibilityLabel="Categoria do edifício" placeholder="Categoria" placeholderTextColor={DragonColors.textMuted} value={category} onChangeText={setCategory} style={styles.input} />
            <TextInput
              accessibilityLabel="Configuração JSON do edifício"
              placeholder="Configuração JSON do edifício"
              placeholderTextColor={DragonColors.textMuted}
              multiline
              autoCapitalize="none"
              value={buildingConfig}
              onChangeText={setBuildingConfig}
              style={styles.editor}
            />
            <PrimaryButton label={enabled ? 'CATÁLOGO ATIVO' : 'CATÁLOGO DESATIVADO'} variant="secondary" onPress={() => { setEnabled(value => !value); }} disabled={busy} />
            <PrimaryButton label="SALVAR EDIFÍCIO" onPress={() => { void saveBuilding(); }} loading={busy} disabled={busy || !buildingKey.trim() || !category.trim()} />
          </View>

          <View style={styles.section}>
            <Text style={styles.heading}>Catálogo atual</Text>
            {catalog.length === 0 ? <Text style={styles.hint}>Nenhum edifício foi configurado.</Text> : catalog.map(item => (
              <View key={item.building_key} style={styles.catalogCard}>
                <Text style={styles.catalogTitle}>{item.building_key}</Text>
                <Text style={styles.hint}>{item.category} · {item.enabled ? 'ativo' : 'desativado'}</Text>
                <PrimaryButton label="EDITAR" variant="secondary" size="sm" onPress={() => {
                  setBuildingKey(item.building_key);
                  setCategory(item.category);
                  setBuildingConfig(JSON.stringify(item.config, null, 2));
                  setEnabled(Boolean(item.enabled));
                }} />
              </View>
            ))}
          </View>

          <View style={styles.section}>
            <Text style={styles.heading}>Catálogo de dragões · Mundo Normal</Text>
            <Text style={styles.hint}>Edite espécies base existentes. Informe elementos, raridade, classe, aparência e basePower; nenhum parâmetro é preenchido automaticamente.</Text>
            <TextInput accessibilityLabel="ID da espécie base existente ou vazio para nova espécie" placeholder="ID existente (vazio para nova espécie)" placeholderTextColor={DragonColors.textMuted} keyboardType="number-pad" value={dragonId} onChangeText={setDragonId} style={styles.input} />
            <TextInput accessibilityLabel="Configuração JSON da espécie" placeholder="JSON da espécie" placeholderTextColor={DragonColors.textMuted} multiline autoCapitalize="none" value={dragonConfig} onChangeText={setDragonConfig} style={styles.editor} />
            <PrimaryButton label={dragonId.trim() ? 'SALVAR ESPÉCIE' : 'CRIAR ESPÉCIE'} onPress={() => { void saveDragon(); }} loading={busy} disabled={busy || !dragonConfig.trim()} />
            {dragonCatalog.map(item => (
              <View key={item.id} style={styles.catalogCard}>
                <Text style={styles.catalogTitle}>{item.name}</Text>
                <Text style={styles.hint}>ID {item.dragon_id} · {item.catalog_key} · {item.elements.join(' · ')} · {item.rarity}</Text>
                <PrimaryButton label="EDITAR" variant="secondary" size="sm" onPress={() => {
                  setDragonId(String(item.dragon_id));
                  setDragonConfig(JSON.stringify({ catalogKey: item.catalog_key, name: item.name, elements: item.elements,
                    rarity: item.rarity, classKey: item.class_key, description: item.description,
                    appearance: item.appearance, stats: item.stats, enabled: Boolean(item.enabled) }, null, 2));
                }} />
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { gap: 22, paddingBottom: 24 },
  section: { gap: 12 },
  heading: { color: DragonColors.text, fontSize: 19, fontWeight: '800' },
  subheading: { color: DragonColors.goldSoft, fontSize: 15, fontWeight: '700', marginTop: 8 },
  hint: { color: DragonColors.textMuted, fontSize: 13, lineHeight: 18 },
  input: { borderColor: DragonColors.border, borderWidth: 1, borderRadius: 12, padding: 12, color: DragonColors.text, backgroundColor: DragonColors.surface },
  editor: { minHeight: 150, textAlignVertical: 'top', borderColor: DragonColors.border, borderWidth: 1, borderRadius: 12, padding: 12, color: DragonColors.text, backgroundColor: DragonColors.surface, fontFamily: 'monospace' },
  catalogCard: { gap: 8, padding: 14, borderColor: DragonColors.border, borderWidth: 1, borderRadius: 14, backgroundColor: DragonColors.surface },
  catalogTitle: { color: DragonColors.text, fontSize: 16, fontWeight: '800' },
});
