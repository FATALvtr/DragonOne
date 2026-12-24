const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const jwt = require('jsonwebtoken');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dragon-one-worlds-'));
process.env.DRAGON_ONE_DB_PATH = path.join(dir, 'worlds.sqlite');
process.env.JWT_SECRET = 'phase-two-test-secret';
const app = require('../src/app');
const db = require('../src/database/database');
let server;
let baseUrl;

async function api(url, { method = 'GET', token, body, key } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (key) headers['Idempotency-Key'] = key;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${baseUrl}${url}`, {
        method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const responseText = await response.text();
    let data;
    try { data = JSON.parse(responseText); }
    catch { throw new Error(`Non-JSON response for ${method} ${url}: ${response.status} ${responseText.slice(0, 200)}`); }
    return { status: response.status, data };
}

describe('FASE 2: fundaÃ§Ã£o de mundos', () => {
    before(async () => {
        server = app.listen(0);
        await new Promise(resolve => server.once('listening', resolve));
        baseUrl = `http://127.0.0.1:${server.address().port}`;
    });
    after(() => {
        server?.close();
        db.close();
        fs.rmSync(dir, { recursive: true, force: true });
    });

    it('aplica migration 5 e preserva integridade de chaves estrangeiras', () => {
        assert.equal(db.prepare('PRAGMA user_version').get().user_version, 14);
        assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
        assert.equal(db.prepare("SELECT availability FROM worlds WHERE world_key='normal'").get().availability, 'active');
        assert.equal(db.prepare("SELECT COUNT(*) n FROM world_building_catalog").get().n, 0);
        assert.equal(db.prepare('SELECT COUNT(*) n FROM world_habitats').get().n, db.prepare('SELECT COUNT(*) n FROM habitats').get().n);
        assert.equal(db.prepare('SELECT COUNT(*) n FROM world_dragon_catalog').get().n, db.prepare('SELECT COUNT(*) n FROM dragons').get().n);
        assert.equal(db.prepare('SELECT COUNT(*) n FROM world_inventory').get().n, db.prepare('SELECT COUNT(*) n FROM inventory').get().n);
        assert.equal(db.prepare('SELECT COUNT(*) n FROM world_inventory_ledger').get().n, 0);
    });

    it('mapeia ilha legada para Mundo Normal sem mudar IDs ou conteÃºdo original', async () => {
        const registration = await api('/api/auth/register', { method: 'POST', body: {
            username: 'worldplayer', email: 'worldplayer@test.local', senha: 'safe-pass-123'
        } });
        assert.equal(registration.status, 201);
        const login = await api('/api/auth/login', { method: 'POST', body: {
            email: 'worldplayer@test.local', senha: 'safe-pass-123'
        } });
        const legacy = db.prepare('SELECT id, name FROM islands WHERE player_id=?').get(registration.data.jogador.id);
        const mapped = db.prepare('SELECT legacy_island_id FROM world_islands WHERE player_id=?').get(registration.data.jogador.id);
        assert.equal(mapped.legacy_island_id, legacy.id);
        const world = await api('/api/worlds/normal', { token: login.data.token });
        assert.equal(world.status, 200);
        assert.equal(world.data.world.world_key, 'normal');
        assert.equal(world.data.world.player_state, 'active');
        assert.equal(world.data.island.legacy_island_id, undefined);
        assert.equal(world.data.island.name, legacy.name);
    });

    it('keeps resource balances world-local and records feed debit in the ledger', async () => {
        const registration = await api('/api/auth/register', { method: 'POST', body: {
            username: 'worldresources', email: 'worldresources@test.local', senha: 'safe-pass-123'
        } });
        const playerId = registration.data.jogador.id;
        const token = jwt.sign({ id: playerId, role: 'player' }, process.env.JWT_SECRET);
        const dragon = db.prepare('SELECT id,world_id FROM player_dragons WHERE player_id=? ORDER BY id LIMIT 1').get(playerId);
        const fed = await api(`/api/players/my-dragons/${dragon.id}/feed`, {
            method: 'POST', token, key: 'phase5-feed-world-resource', body: {}
        });
        assert.equal(fed.status, 200, JSON.stringify(fed.data));
        assert.equal(fed.data.comidaRestante, 480);
        assert.equal(db.prepare("SELECT delta FROM world_inventory_ledger WHERE player_id=? AND world_id=? AND item_name='comida'")
            .get(playerId, dragon.world_id).delta, -20);
        assert.throws(() => db.prepare('UPDATE world_inventory_ledger SET delta=1 WHERE player_id=?').run(playerId), /append-only/);
        assert.throws(() => db.prepare('DELETE FROM world_inventory_ledger WHERE player_id=?').run(playerId), /append-only/);
        assert.equal(db.prepare("SELECT quantity FROM inventory WHERE player_id=? AND item_name='comida'").get(playerId).quantity, 480);
        db.prepare(`INSERT INTO admin_role_assignments(player_id,role_key) VALUES(?,'principal_admin')`).run(playerId);
        const created = await api('/api/admin/worlds', { method: 'POST', token, key: 'phase5-create-zero-world', body: {
            worldKey: 'zero-resources', name: 'Zero Resources', availability: 'active', config: { initialIslandName: 'New Island' }
        } });
        assert.equal(created.status, 201);
        const unlock = await api(`/api/admin/worlds/zero-resources/players/${playerId}/progress`, {
            method: 'PUT', token, key: 'phase5-unlock-zero-world', body: { state: 'active', progress: {} }
        });
        assert.equal(unlock.status, 200);
        const normalResources = await api('/api/players/resources?worldKey=normal', { token });
        const otherResources = await api('/api/players/resources?worldKey=zero-resources', { token });
        assert.equal(normalResources.data.resources.ouro, 1000);
        assert.equal(normalResources.data.resources.comida, 480);
        assert.equal(otherResources.data.resources.ouro, 0);
        assert.equal(otherResources.data.resources.comida, 0);
        assert.equal(db.prepare("SELECT COUNT(*) n FROM world_inventory WHERE player_id=? AND world_id=(SELECT id FROM worlds WHERE world_key='zero-resources')")
            .get(playerId).n, 0);
        const configured = await api('/api/admin/worlds/zero-resources/buildings/world-costly', {
            method: 'PUT', token, key: 'phase5-config-world-costly', body: {
                category: 'building', enabled: true, config: { construction: { cost: { ouro: 1 }, durationSeconds: 0 } }
            }
        });
        assert.equal(configured.status, 200);
        const otherWorld = await api('/api/worlds/zero-resources', { token });
        const rejectedBuild = await api(`/api/worlds/zero-resources/islands/${otherWorld.data.island.id}/buildings`, {
            method: 'POST', token, key: 'phase5-no-cross-world-debit', body: { buildingKey: 'world-costly' }
        });
        assert.equal(rejectedBuild.status, 409);
        assert.equal(rejectedBuild.data.code, 'INSUFFICIENT_RESOURCES');
        assert.equal(db.prepare("SELECT quantity FROM world_inventory WHERE player_id=? AND world_id=(SELECT id FROM worlds WHERE world_key='normal') AND item_name='ouro'")
            .get(playerId).quantity, 1000);
    });

    it('nÃ£o permite consulta de mundo sem autenticaÃ§Ã£o e isola progresso entre jogadores', async () => {
        assert.equal((await api('/api/worlds')).status, 401);
        const registration = await api('/api/auth/register', { method: 'POST', body: {
            username: 'worldplayer2', email: 'worldplayer2@test.local', senha: 'safe-pass-123'
        } });
        const login = await api('/api/auth/login', { method: 'POST', body: {
            email: 'worldplayer2@test.local', senha: 'safe-pass-123'
        } });
        const worlds = await api('/api/worlds', { token: login.data.token });
        assert.equal(worlds.data.worlds.find(world => world.world_key === 'normal').player_state, 'active');
        assert.equal(worlds.data.worlds.filter(world => world.player_state === 'active').length, 1);
        assert.equal(db.prepare('SELECT state FROM player_world_progress WHERE player_id=? AND world_id=(SELECT id FROM worlds WHERE world_key=?)')
            .get(registration.data.jogador.id, 'zero-resources').state, 'locked');
    });

    it('restringe a configuraÃ§Ã£o de edifÃ­cios ao RBAC e repete alteraÃ§Ãµes idempotentes', async () => {
        const registration = await api('/api/auth/register', { method: 'POST', body: {
            username: 'worldadmin', email: 'worldadmin@test.local', senha: 'safe-pass-123'
        } });
        const playerId = registration.data.jogador.id;
        const viewerToken = jwt.sign({ id: playerId, role: 'player' }, process.env.JWT_SECRET);
        const denied = await api('/api/admin/worlds/normal/buildings/habitat.test', {
            method: 'PUT', token: viewerToken, key: 'phase2-denied', body: { category: 'habitat', config: {} }
        });
        assert.equal(denied.status, 403);

        db.prepare(`INSERT INTO admin_role_assignments(player_id, role_key) VALUES(?, 'principal_admin')`).run(playerId);
        const adminToken = jwt.sign({ id: playerId, role: 'player' }, process.env.JWT_SECRET);
        const payload = { category: 'habitat', enabled: true, config: { capacity: { configurable: true }, cost: null, durationSeconds: null } };
        const created = await api('/api/admin/worlds/normal/buildings/habitat.test', {
            method: 'PUT', token: adminToken, key: 'phase2-catalog-01', body: payload
        });
        assert.equal(created.status, 200);
        assert.deepEqual(created.data.building.config, payload.config);
        const replay = await api('/api/admin/worlds/normal/buildings/habitat.test', {
            method: 'PUT', token: adminToken, key: 'phase2-catalog-01', body: payload
        });
        assert.equal(replay.status, 200);
        assert.equal(replay.data.building.id, created.data.building.id);
        assert.equal(db.prepare("SELECT COUNT(*) n FROM world_building_catalog WHERE building_key='habitat.test'").get().n, 1);
        assert.equal(db.prepare("SELECT COUNT(*) n FROM audit_events WHERE actor_player_id=? AND action LIKE '%buildings/:buildingKey'").get(playerId).n, 2);
        assert.deepEqual(db.prepare("SELECT outcome FROM audit_events WHERE actor_player_id=? AND action LIKE '%buildings/:buildingKey' ORDER BY id").all(playerId).map(row => row.outcome), ['denied', 'success']);
    });

    it('configura catÃ¡logo de dragÃµes por mundo, valida campos, autoriza e preenche coleÃ§Ã£o existente', async () => {
        const registration = await api('/api/auth/register', { method: 'POST', body: {
            username: 'dragoncatalogowner', email: 'dragoncatalogowner@test.local', senha: 'safe-pass-123'
        } });
        const playerId = registration.data.jogador.id;
        const token = jwt.sign({ id: playerId, role: 'player' }, process.env.JWT_SECRET);
        const dragon = db.prepare('SELECT id FROM dragons ORDER BY id LIMIT 1').get();
        assert.equal((await api('/api/admin/worlds/normal/dragons', { token })).status, 403);
        db.prepare(`INSERT INTO admin_role_assignments(player_id, role_key) VALUES(?, 'principal_admin')`).run(playerId);
        const input = { catalogKey: 'legacy-flame', name: 'Chama do Vale', elements: ['Fogo', 'Vento'], rarity: 'configurada',
            classKey: 'classe-configurada', description: 'EspÃ©cie de teste', appearance: { assetKey: 'dragon.flame' },
            stats: { basePower: 77 }, enabled: true };
        const invalid = await api(`/api/admin/worlds/normal/dragons/${dragon.id}`, {
            method: 'PUT', token, key: 'phase3-dragon-invalid', body: { ...input, stats: {} }
        });
        assert.equal(invalid.status, 400);
        const saved = await api(`/api/admin/worlds/normal/dragons/${dragon.id}`, {
            method: 'PUT', token, key: 'phase3-dragon-valid', body: input
        });
        assert.equal(saved.status, 200, JSON.stringify(saved.data));
        const replay = await api(`/api/admin/worlds/normal/dragons/${dragon.id}`, {
            method: 'PUT', token, key: 'phase3-dragon-valid', body: input
        });
        assert.equal(replay.status, 200);
        const collection = await api('/api/players/my-dragons', { token });
        assert.equal(collection.data.dragons[0].name, 'Chama do Vale');
        assert.equal(collection.data.dragons[0].class_key, 'classe-configurada');
        assert.equal(JSON.parse(collection.data.dragons[0].stats_json).basePower, 77);
        assert.equal(db.prepare('SELECT COUNT(*) n FROM world_dragon_catalog WHERE world_id=(SELECT id FROM worlds WHERE world_key=?) AND dragon_id=?')
            .get('normal', dragon.id).n, 1);
        assert.deepEqual(db.prepare("SELECT outcome FROM audit_events WHERE action='world.dragon_catalog.upsert' ORDER BY id").all().map(row => row.outcome), ['success']);
        const encyclopedia = await api('/api/worlds/normal/dragon-catalog', { token });
        assert.equal(encyclopedia.status, 200);
        assert.equal(encyclopedia.data.total, db.prepare("SELECT COUNT(*) n FROM world_dragon_catalog WHERE world_id=(SELECT id FROM worlds WHERE world_key='normal') AND enabled=1").get().n);
        assert.equal(encyclopedia.data.discovered, 1);
        assert.equal(encyclopedia.data.dragons.find(item => item.dragon_id === dragon.id).discovered, true);
    });

    it('cria nova espÃ©cie com metadados completos, transaÃ§Ã£o e idempotÃªncia', async () => {
        const registration = await api('/api/auth/register', { method: 'POST', body: {
            username: 'newdragonadmin', email: 'newdragonadmin@test.local', senha: 'safe-pass-123'
        } });
        const playerId = registration.data.jogador.id;
        const token = jwt.sign({ id: playerId, role: 'player' }, process.env.JWT_SECRET);
        const denied = await api('/api/admin/worlds/normal/dragons', { method: 'POST', token,
            key: 'phase3-new-dragon-deny', body: {} });
        assert.equal(denied.status, 403);
        db.prepare(`INSERT INTO admin_role_assignments(player_id, role_key) VALUES(?, 'principal_admin')`).run(playerId);
        const payload = { catalogKey: 'test-cinder', name: 'Cinder', elements: ['Fire', 'Stone'], rarity: 'configured',
            classKey: 'configured-class', description: 'test entry', appearance: { assetKey: 'own.cinder' },
            stats: { basePower: 42 }, enabled: true };
        const response = await api('/api/admin/worlds/normal/dragons', { method: 'POST', token,
            key: 'phase3-new-dragon-create', body: payload });
        assert.equal(response.status, 201, JSON.stringify(response.data));
        const replay = await api('/api/admin/worlds/normal/dragons', { method: 'POST', token,
            key: 'phase3-new-dragon-create', body: payload });
        assert.equal(replay.status, 201);
        assert.equal(replay.data.dragon.dragon_id, response.data.dragon.dragon_id);
        assert.equal(db.prepare("SELECT COUNT(*) n FROM world_dragon_catalog WHERE catalog_key='test-cinder'").get().n, 1);
        assert.deepEqual(db.prepare('SELECT element FROM dragon_elements WHERE dragon_id=? ORDER BY id')
            .all(response.data.dragon.dragon_id).map(row => row.element), ['Fire', 'Stone']);
        assert.equal(db.prepare("SELECT COUNT(*) n FROM audit_events WHERE action='world.dragon_catalog.create'").get().n, 1);
    });

    it('configura receitas de reproduÃ§Ã£o com RBAC, isolamento por mundo, validaÃ§Ã£o e auditoria', async () => {
        const registration = await api('/api/auth/register', { method: 'POST', body: {
            username: 'recipeowner', email: 'recipeowner@test.local', senha: 'safe-pass-123'
        } });
        const playerId = registration.data.jogador.id;
        const token = jwt.sign({ id: playerId, role: 'player' }, process.env.JWT_SECRET);
        const denied = await api('/api/admin/worlds/normal/breeding-recipes', { token });
        assert.equal(denied.status, 403);
        db.prepare(`INSERT INTO admin_role_assignments(player_id,role_key) VALUES(?,'principal_admin')`).run(playerId);
        const recipe = db.prepare('SELECT * FROM breeding_recipes ORDER BY id LIMIT 1').get();
        const result = db.prepare('SELECT offspring_dragon_id,weight FROM breeding_recipe_results WHERE recipe_id=? LIMIT 1').get(recipe.id);
        const payload = { parent1DragonId: recipe.parent1_dragon_id, parent2DragonId: recipe.parent2_dragon_id,
            breedingSeconds: recipe.breeding_seconds, incubationSeconds: recipe.incubation_seconds, enabled: true,
            results: [{ dragonId: result.offspring_dragon_id, weight: result.weight, enabled: true }] };
        const invalid = await api('/api/admin/worlds/normal/breeding-recipes/test.recipe', {
            method: 'PUT', token, key: 'phase4-recipe-invalid', body: { ...payload, breedingSeconds: 0 }
        });
        assert.equal(invalid.status, 400);
        const saved = await api('/api/admin/worlds/normal/breeding-recipes/test.recipe', {
            method: 'PUT', token, key: 'phase4-recipe-save', body: payload
        });
        assert.equal(saved.status, 200, JSON.stringify(saved.data));
        const listed = await api('/api/admin/worlds/normal/breeding-recipes', { token });
        assert.ok(listed.data.recipes.some(item => item.recipe_key === 'test.recipe'));
        assert.equal(db.prepare("SELECT COUNT(*) n FROM audit_events WHERE actor_player_id=? AND action='world.breeding_recipe.upsert'")
            .get(playerId).n, 1);
        const world = await api('/api/admin/worlds', { method: 'POST', token, key: 'phase4-empty-recipes-world', body: {
            worldKey: 'empty-recipes', name: 'Empty Recipes', availability: 'active', config: { initialIslandName: 'Island' }
        } });
        assert.equal(world.status, 201);
        assert.equal(db.prepare(`SELECT COUNT(*) n FROM world_breeding_recipes WHERE world_id=(SELECT id FROM worlds WHERE world_key='empty-recipes')`)
            .get().n, 0);
    });

    it('coleta produÃ§Ã£o configurada com limite, isolamento por mundo, ledger e idempotÃªncia', async () => {
        const registration = await api('/api/auth/register', { method: 'POST', body: {
            username: 'producer', email: 'producer@test.local', senha: 'safe-pass-123'
        } });
        const playerId = registration.data.jogador.id;
        const token = jwt.sign({ id: playerId, role: 'player' }, process.env.JWT_SECRET);
        db.prepare(`INSERT INTO admin_role_assignments(player_id,role_key) VALUES(?,'principal_admin')`).run(playerId);
        const configured = await api('/api/admin/worlds/normal/buildings/producer.test', { method: 'PUT', token,
            key: 'phase5-production-config', body: { category: 'production', enabled: true, config: {
                footprint: { width: 1, height: 1 },
                construction: { cost: {}, durationSeconds: 0 },
                production: { itemName: 'ouro', amountPerCycle: 5, cycleSeconds: 60, storageCap: 10 }
            } } });
        assert.equal(configured.status, 200);
        const island = db.prepare('SELECT id FROM world_islands WHERE player_id=?').get(playerId);
        const built = await api(`/api/worlds/normal/islands/${island.id}/buildings`, { method: 'POST', token,
            key: 'phase5-production-build', body: { buildingKey: 'producer.test', position: { x: 0, y: 0 } } });
        assert.equal(built.status, 201);
        db.prepare("UPDATE player_buildings SET last_production_at=datetime('now','-3600 seconds') WHERE id=?").run(built.data.building.id);
        const collected = await api(`/api/worlds/normal/islands/${island.id}/buildings/${built.data.building.id}/collect`, {
            method: 'POST', token, key: 'phase5-production-collect'
        });
        assert.equal(collected.status, 200, JSON.stringify(collected.data));
        assert.equal(collected.data.production.amount, 10);
        assert.equal(collected.data.production.balance, 1010);
        assert.equal(db.prepare("SELECT delta FROM world_inventory_ledger WHERE source_type='building.production' AND source_id=?")
            .get(String(built.data.building.id)).delta, 10);
        const replay = await api(`/api/worlds/normal/islands/${island.id}/buildings/${built.data.building.id}/collect`, {
            method: 'POST', token, key: 'phase5-production-collect'
        });
        assert.equal(replay.data.production.amount, 10);
        assert.equal(db.prepare("SELECT quantity FROM world_inventory WHERE player_id=? AND item_name='ouro'").get(playerId).quantity, 1010);
    });

    it('administra e aplica evoluÃ§Ã£o configurada sem duplicar custo ou histÃ³rico', async () => {
        const registration = await api('/api/auth/register', { method: 'POST', body: {
            username: 'evolutionowner', email: 'evolutionowner@test.local', senha: 'safe-pass-123'
        } });
        const playerId = registration.data.jogador.id;
        const token = jwt.sign({ id: playerId, role: 'player' }, process.env.JWT_SECRET);
        const owned = db.prepare('SELECT id,dragon_id FROM player_dragons WHERE player_id=? AND world_id=(SELECT id FROM worlds WHERE world_key=\'normal\') ORDER BY id LIMIT 1').get(playerId);
        const target = db.prepare('SELECT dragon_id FROM world_dragon_catalog WHERE world_id=(SELECT id FROM worlds WHERE world_key=\'normal\') AND dragon_id<>? ORDER BY dragon_id LIMIT 1').get(owned.dragon_id);
        assert.ok(target);
        const denied = await api('/api/admin/worlds/normal/evolution-rules', { token });
        assert.equal(denied.status, 403);
        db.prepare(`INSERT INTO admin_role_assignments(player_id,role_key) VALUES(?,'principal_admin')`).run(playerId);
        const rulePayload = { inputDragonId: owned.dragon_id, outputDragonId: target.dragon_id, minLevel: 1, minExperience: 0,
            resultLevel: 2, resultExperience: 0, cost: { ouro: 25 }, requirements: { buildingKeys: [] }, enabled: true };
        const invalid = await api('/api/admin/worlds/normal/evolution-rules/test.evolve', { method: 'PUT', token,
            key: 'phase4-evolution-invalid', body: { ...rulePayload, resultLevel: 0 } });
        assert.equal(invalid.status, 400);
        const saved = await api('/api/admin/worlds/normal/evolution-rules/test.evolve', { method: 'PUT', token,
            key: 'phase4-evolution-save', body: rulePayload });
        assert.equal(saved.status, 200, JSON.stringify(saved.data));
        const options = await api('/api/players/evolutions?worldKey=normal', { token });
        assert.equal(options.data.evolutions.find(item => item.ownershipId === owned.id)?.eligible, true);
        const before = db.prepare("SELECT quantity FROM world_inventory WHERE player_id=? AND item_name='ouro'").get(playerId).quantity;
        const evolved = await api(`/api/players/my-dragons/${owned.id}/evolve`, { method: 'POST', token,
            key: 'phase4-evolution-apply', body: { worldKey: 'normal', ruleKey: 'test.evolve' } });
        assert.equal(evolved.status, 200, JSON.stringify(evolved.data));
        assert.equal(evolved.data.evolution.dragonId, target.dragon_id);
        assert.equal(db.prepare('SELECT dragon_id,level FROM player_dragons WHERE id=?').get(owned.id).dragon_id, target.dragon_id);
        assert.equal(db.prepare("SELECT quantity FROM world_inventory WHERE player_id=? AND item_name='ouro'").get(playerId).quantity, before - 25);
        assert.equal(db.prepare('SELECT COUNT(*) n FROM dragon_evolution_history WHERE player_dragon_id=?').get(owned.id).n, 1);
        const replay = await api(`/api/players/my-dragons/${owned.id}/evolve`, { method: 'POST', token,
            key: 'phase4-evolution-apply', body: { worldKey: 'normal', ruleKey: 'test.evolve' } });
        assert.equal(replay.status, 200);
        assert.equal(db.prepare('SELECT COUNT(*) n FROM dragon_evolution_history WHERE player_dragon_id=?').get(owned.id).n, 1);
        assert.throws(() => db.prepare('DELETE FROM dragon_evolution_history WHERE player_dragon_id=?').run(owned.id), /append-only/);
    });

    it('constrÃ³i e melhora somente com plano configurado, cobrando recursos uma vez', async () => {
        const registration = await api('/api/auth/register', { method: 'POST', body: {
            username: 'builder', email: 'builder@test.local', senha: 'safe-pass-123'
        } });
        const playerId = registration.data.jogador.id;
        db.prepare(`INSERT INTO admin_role_assignments(player_id, role_key) VALUES(?, 'principal_admin')`).run(playerId);
        const token = jwt.sign({ id: playerId, role: 'player' }, process.env.JWT_SECRET);
        const island = db.prepare('SELECT id FROM world_islands WHERE player_id=?').get(playerId);
        const initialGold = db.prepare("SELECT quantity FROM world_inventory WHERE player_id=? AND world_id=(SELECT id FROM worlds WHERE world_key='normal') AND item_name='ouro'").get(playerId).quantity;
        const layout = await api('/api/admin/worlds/normal/settings', {
            method: 'PUT', token, key: 'phase2-world-layout', body: { config: { primary: true, layout: { width: 4, height: 4 } } }
        });
        assert.equal(layout.status, 200);
        const config = { category: 'habitat', enabled: true, config: {
            name: 'Habitat Basico', habitat: { element: 'Fogo', capacity: 2 },
            footprint: { width: 2, height: 2 },
            construction: { cost: { ouro: 10 }, durationSeconds: 0, requirements: { islandLevelMin: 1 } },
            upgrades: { '2': { cost: { ouro: 5 }, durationSeconds: 0, requirements: {}, capacity: 3 } }
        } };
        const configured = await api('/api/admin/worlds/normal/buildings/habitat.basic', {
            method: 'PUT', token, key: 'phase2-build-config', body: config
        });
        assert.equal(configured.status, 200);
        const built = await api(`/api/worlds/normal/islands/${island.id}/buildings`, {
            method: 'POST', token, key: 'phase2-build-once', body: { buildingKey: 'habitat.basic', position: { x: 1, y: 2 } }
        });
        assert.equal(built.status, 201);
        assert.equal(built.data.building.state, 'completed');
        db.prepare(`INSERT INTO world_building_catalog(world_id, building_key, category, enabled, config_json)
            SELECT id, 'decor.test', 'decoration', 1, ? FROM worlds WHERE world_key='normal'`)
            .run(JSON.stringify({ footprint: { width: 1, height: 1 }, construction: { cost: {}, durationSeconds: 0 } }));
        const collision = await api(`/api/worlds/normal/islands/${island.id}/buildings`, {
            method: 'POST', token, key: 'phase2-layout-collision', body: { buildingKey: 'decor.test', position: { x: 2, y: 2 } }
        });
        assert.equal(collision.status, 409);
        assert.equal(collision.data.code, 'BUILDING_SPACE_OCCUPIED');
        const invalidResize = await api('/api/admin/worlds/normal/settings', {
            method: 'PUT', token, key: 'phase2-layout-invalid-resize',
            body: { config: { layout: { width: 1, height: 1 } } }
        });
        assert.equal(invalidResize.status, 409);
        assert.equal(invalidResize.data.code, 'BUILDING_OUT_OF_BOUNDS');
        const buildReplay = await api(`/api/worlds/normal/islands/${island.id}/buildings`, {
            method: 'POST', token, key: 'phase2-build-once', body: { buildingKey: 'habitat.basic', position: { x: 1, y: 2 } }
        });
        assert.equal(buildReplay.data.building.id, built.data.building.id);
        assert.equal(db.prepare("SELECT quantity FROM world_inventory WHERE player_id=? AND world_id=(SELECT id FROM worlds WHERE world_key='normal') AND item_name='ouro'").get(playerId).quantity, initialGold - 10);
        const upgraded = await api(`/api/worlds/normal/islands/${island.id}/buildings/${built.data.building.id}/upgrade`, {
            method: 'POST', token, key: 'phase2-upgrade-once', body: {}
        });
        assert.equal(upgraded.status, 200, JSON.stringify(upgraded.data));
        assert.equal(upgraded.data.building.level, 2);
        assert.equal(db.prepare("SELECT quantity FROM world_inventory WHERE player_id=? AND world_id=(SELECT id FROM worlds WHERE world_key='normal') AND item_name='ouro'").get(playerId).quantity, initialGold - 15);
        assert.equal(db.prepare("SELECT COUNT(*) n FROM world_inventory_ledger WHERE player_id=? AND item_name='ouro' AND delta<0").get(playerId).n, 2);
        const world = await api('/api/worlds/normal', { token });
        assert.equal(world.data.habitats.length, 1);
        assert.equal(world.data.habitats[0].capacity, 3);
        const dragon = db.prepare('SELECT id FROM player_dragons WHERE player_id=?').get(playerId);
        const assigned = await api(`/api/worlds/normal/dragons/${dragon.id}/habitat`, {
            method: 'PATCH', token, key: 'phase2-habitat-assignment', body: { habitatId: world.data.habitats[0].id }
        });
        assert.equal(assigned.status, 200);
        assert.equal(assigned.data.habitat.dragons_count, 1);
        assert.equal(db.prepare('SELECT world_habitat_id FROM player_dragons WHERE id=?').get(dragon.id).world_habitat_id, world.data.habitats[0].id);
        const resetLayout = await api('/api/admin/worlds/normal/settings', {
            method: 'PUT', token, key: 'phase2-world-layout-reset', body: { config: { primary: true } }
        });
        assert.equal(resetLayout.status, 200);
    });

    it('rejeita recursos insuficientes e impede acesso a ilha alheia sem cobrar', async () => {
        const first = await api('/api/auth/register', { method: 'POST', body: {
            username: 'builderone', email: 'builderone@test.local', senha: 'safe-pass-123'
        } });
        const second = await api('/api/auth/register', { method: 'POST', body: {
            username: 'buildertwo', email: 'buildertwo@test.local', senha: 'safe-pass-123'
        } });
        const token = jwt.sign({ id: first.data.jogador.id, role: 'player' }, process.env.JWT_SECRET);
        const ownIsland = db.prepare('SELECT id FROM world_islands WHERE player_id=?').get(first.data.jogador.id);
        const otherIsland = db.prepare('SELECT id FROM world_islands WHERE player_id=?').get(second.data.jogador.id);
        db.prepare(`INSERT INTO world_building_catalog(world_id, building_key, category, enabled, config_json)
            SELECT id, 'costly', 'building', 1, ? FROM worlds WHERE world_key='normal'`)
            .run(JSON.stringify({ construction: { cost: { ouro: 1000000 }, durationSeconds: 0 } }));
        const before = db.prepare("SELECT quantity FROM world_inventory WHERE player_id=? AND world_id=(SELECT id FROM worlds WHERE world_key='normal') AND item_name='ouro'").get(first.data.jogador.id).quantity;
        const expensive = await api(`/api/worlds/normal/islands/${ownIsland.id}/buildings`, {
            method: 'POST', token, key: 'phase2-expensive', body: { buildingKey: 'costly' }
        });
        assert.equal(expensive.status, 409);
        assert.equal(expensive.data.code, 'INSUFFICIENT_RESOURCES');
        const crossAccount = await api(`/api/worlds/normal/islands/${otherIsland.id}/buildings`, {
            method: 'POST', token, key: 'phase2-cross-island', body: { buildingKey: 'costly' }
        });
        assert.equal(crossAccount.status, 404);
        assert.equal(db.prepare("SELECT quantity FROM world_inventory WHERE player_id=? AND world_id=(SELECT id FROM worlds WHERE world_key='normal') AND item_name='ouro'").get(first.data.jogador.id).quantity, before);
    });

    it('concilia temporizador configurado e valida dependencia entre construÃ§Ãµes', async () => {
        const registration = await api('/api/auth/register', { method: 'POST', body: {
            username: 'buildertimer', email: 'buildertimer@test.local', senha: 'safe-pass-123'
        } });
        const playerId = registration.data.jogador.id;
        db.prepare(`INSERT INTO admin_role_assignments(player_id, role_key) VALUES(?, 'principal_admin')`).run(playerId);
        const token = jwt.sign({ id: playerId, role: 'player' }, process.env.JWT_SECRET);
        const island = db.prepare('SELECT id FROM world_islands WHERE player_id=?').get(playerId);
        const configure = async (key, plan) => api(`/api/admin/worlds/normal/buildings/${key}`, {
            method: 'PUT', token, key: `phase2-config-${key}`, body: { category: 'building', enabled: true, config: { construction: plan } }
        });
        assert.equal((await configure('foundation', { cost: {}, durationSeconds: 60 })).status, 200);
        assert.equal((await configure('dependent', { cost: {}, durationSeconds: 0, requirements: { buildingKeys: ['foundation'] } })).status, 200);
        const blocked = await api(`/api/worlds/normal/islands/${island.id}/buildings`, {
            method: 'POST', token, key: 'phase2-dependency-blocked', body: { buildingKey: 'dependent' }
        });
        assert.equal(blocked.status, 409);
        const foundation = await api(`/api/worlds/normal/islands/${island.id}/buildings`, {
            method: 'POST', token, key: 'phase2-timed-foundation', body: { buildingKey: 'foundation' }
        });
        assert.equal(foundation.data.building.state, 'constructing');
        db.prepare('UPDATE player_buildings SET state_json=? WHERE id=?')
            .run(JSON.stringify({ readyAt: new Date(Date.now() - 1000).toISOString() }), foundation.data.building.id);
        const world = await api('/api/worlds/normal', { token });
        assert.equal(world.data.buildings.find(item => item.id === foundation.data.building.id).state, 'completed');
        assert.equal(db.prepare(`SELECT COUNT(*) n FROM player_buildings pb
            JOIN world_building_catalog c ON c.id=pb.catalog_id
            WHERE pb.player_id=? AND pb.world_id=(SELECT id FROM worlds WHERE world_key='normal')
              AND pb.island_id=? AND c.building_key='foundation' AND pb.state='completed'`).get(playerId, island.id).n, 1);
        const dependent = await api(`/api/worlds/normal/islands/${island.id}/buildings`, {
            method: 'POST', token, key: 'phase2-dependency-ready', body: { buildingKey: 'dependent' }
        });
        assert.equal(dependent.status, 201, JSON.stringify(dependent.data));
        assert.equal(dependent.data.building.state, 'completed');
    });

    it('cria mundo em estado configurado e desbloqueia progresso apenas para o jogador autorizado', async () => {
        const admin = await api('/api/auth/register', { method: 'POST', body: {
            username: 'worldowner', email: 'worldowner@test.local', senha: 'safe-pass-123'
        } });
        const player = await api('/api/auth/register', { method: 'POST', body: {
            username: 'worldguest', email: 'worldguest@test.local', senha: 'safe-pass-123'
        } });
        const adminId = admin.data.jogador.id;
        const playerId = player.data.jogador.id;
        db.prepare(`INSERT INTO admin_role_assignments(player_id, role_key) VALUES(?, 'principal_admin')`).run(adminId);
        const adminToken = jwt.sign({ id: adminId, role: 'player' }, process.env.JWT_SECRET);
        const playerToken = jwt.sign({ id: playerId, role: 'player' }, process.env.JWT_SECRET);
        const created = await api('/api/admin/worlds', {
            method: 'POST', token: adminToken, key: 'phase2-create-ancient',
            body: { worldKey: 'ancient', name: 'Mundo Antigo', availability: 'future', config: { initialIslandName: 'Ilha Antiga' } }
        });
        assert.equal(created.status, 201);
        const activate = await api('/api/admin/worlds/ancient/availability', {
            method: 'PUT', token: adminToken, key: 'phase2-activate-ancient', body: { availability: 'active' }
        });
        assert.equal(activate.status, 200);
        const beforeUnlock = await api('/api/worlds/ancient', { token: playerToken });
        assert.equal(beforeUnlock.data.world.player_state, 'locked');
        assert.equal(beforeUnlock.data.island, null);
        const unlock = await api(`/api/admin/worlds/ancient/players/${playerId}/progress`, {
            method: 'PUT', token: adminToken, key: 'phase2-unlock-player',
            body: { state: 'active', progress: { source: 'test' } }
        });
        assert.equal(unlock.status, 200);
        const afterUnlock = await api('/api/worlds/ancient', { token: playerToken });
        assert.equal(afterUnlock.data.world.player_state, 'active');
        assert.equal(afterUnlock.data.island.name, 'Ilha Antiga');
        const ancientWorldId = db.prepare("SELECT id FROM worlds WHERE world_key='ancient'").get().id;
        db.prepare('INSERT INTO player_dragons(player_id,dragon_id,world_id) VALUES(?,?,?)').run(playerId, 2, ancientWorldId);
        const normalCollection = await api('/api/players/my-dragons', { token: playerToken });
        const ancientCollection = await api('/api/players/my-dragons?worldKey=ancient', { token: playerToken });
        assert.equal(normalCollection.data.total, 1);
        assert.equal(normalCollection.data.worldKey, 'normal');
        assert.equal(ancientCollection.data.total, 1);
        assert.equal(ancientCollection.data.worldKey, 'ancient');
        assert.equal(ancientCollection.data.dragons[0].dragon_id, 2);
        const untouched = db.prepare('SELECT state FROM player_world_progress WHERE player_id=? AND world_id=(SELECT id FROM worlds WHERE world_key=?)')
            .get(adminId, 'ancient');
        assert.equal(untouched.state, 'locked');
        const newPlayer = await api('/api/auth/register', { method: 'POST', body: {
            username: 'worldguest2', email: 'worldguest2@test.local', senha: 'safe-pass-123'
        } });
        assert.equal(db.prepare('SELECT state FROM player_world_progress WHERE player_id=? AND world_id=(SELECT id FROM worlds WHERE world_key=?)')
            .get(newPlayer.data.jogador.id, 'ancient').state, 'locked');
    });

    it('impede reproduÃ§Ã£o entre mundos e limita sessÃµes/ovos ao mundo consultado', async () => {
        const registration = await api('/api/auth/register', { method: 'POST', body: {
            username: 'worldbreeder', email: 'worldbreeder@test.local', senha: 'safe-pass-123'
        } });
        const playerId = registration.data.jogador.id;
        const token = jwt.sign({ id: playerId, role: 'player' }, process.env.JWT_SECRET);
        db.prepare(`INSERT INTO admin_role_assignments(player_id,role_key) VALUES(?,'principal_admin')`).run(playerId);
        const created = await api('/api/admin/worlds', { method: 'POST', token, key: 'phase4-world-create', body: {
            worldKey: 'breeding-world', name: 'Breeding World', availability: 'active', config: { initialIslandName: 'Breeding Island' }
        } });
        assert.equal(created.status, 201);
        const unlock = await api(`/api/admin/worlds/breeding-world/players/${playerId}/progress`, {
            method: 'PUT', token, key: 'phase4-world-unlock', body: { state: 'active', progress: {} }
        });
        assert.equal(unlock.status, 200);
        const species = db.prepare('SELECT id FROM dragons ORDER BY id LIMIT 1').get();
        const configured = await api(`/api/admin/worlds/breeding-world/dragons/${species.id}`, {
            method: 'PUT', token, key: 'phase4-world-species', body: { catalogKey: 'world-parent', name: 'World Parent',
                elements: ['Configured'], rarity: 'configured', classKey: 'configured', description: null,
                appearance: {}, stats: { basePower: 10 }, enabled: true }
        });
        assert.equal(configured.status, 200);
        const worldId = db.prepare("SELECT id FROM worlds WHERE world_key='breeding-world'").get().id;
        const otherWorldDragon = db.prepare('INSERT INTO player_dragons(player_id,dragon_id,level,experience,world_id) VALUES(?,?,4,0,?)')
            .run(playerId, species.id, worldId);
        const normalDragon = db.prepare('SELECT id FROM player_dragons WHERE player_id=? AND world_id=(SELECT id FROM worlds WHERE world_key=?) ORDER BY id LIMIT 1')
            .get(playerId, 'normal');
        const mixedNormal = await api('/api/breeding/start', { method: 'POST', token, key: 'phase4-mixed-normal',
            body: { parent1Id: normalDragon.id, parent2Id: Number(otherWorldDragon.lastInsertRowid), worldKey: 'normal' } });
        assert.equal(mixedNormal.status, 404);
        const mixedOther = await api('/api/breeding/start', { method: 'POST', token, key: 'phase4-mixed-other',
            body: { parent1Id: normalDragon.id, parent2Id: Number(otherWorldDragon.lastInsertRowid), worldKey: 'breeding-world' } });
        assert.equal(mixedOther.status, 404);
        assert.throws(() => db.prepare(`INSERT INTO breeding_sessions(player_id,world_id,parent1_id,parent2_id,status,finishes_at)
            VALUES(?,?,?,?,'breeding',datetime('now','+10 seconds'))`).run(playerId, worldId, normalDragon.id,
            Number(otherWorldDragon.lastInsertRowid)), /same world/);
        const noLeak = await api('/api/breeding?worldKey=breeding-world', { token });
        assert.equal(noLeak.status, 200);
        assert.equal(noLeak.data.total, 0);
        const eggs = await api('/api/breeding/eggs?worldKey=breeding-world', { token });
        assert.equal(eggs.data.total, 0);
    });
});

