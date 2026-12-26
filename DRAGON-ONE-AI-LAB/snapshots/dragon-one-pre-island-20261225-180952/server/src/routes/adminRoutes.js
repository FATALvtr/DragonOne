const express = require('express');
const router = express.Router();
const authenticate = require('../middleware/authMiddleware');
const authorizePermission = require('../middleware/authorizePermission');
const { ROLE_PERMISSIONS } = require('../security/permissions');
const db = require('../database/database');
const idempotency = require('../middleware/idempotency');
const { DomainError, validateWorldLayout } = require('../services/worldBuildingService');

const WORLD_STATES = new Set(['active', 'locked', 'temporarily_unavailable', 'future']);
const crypto = require('node:crypto');

router.get('/permissions', authenticate, authorizePermission('admin.read'), (req, res) => {
    const permissions = Object.fromEntries(req.adminRoles.map(role => [role, ROLE_PERMISSIONS[role]]));
    return res.json({ roles: req.adminRoles, permissions });
});

router.get('/worlds', authenticate, authorizePermission('worlds.manage'), (req, res) => {
    const worlds = db.prepare(`SELECT id, world_key, name, availability, config_json, created_at
        FROM worlds ORDER BY id`).all().map(world => ({
        ...world, config: JSON.parse(world.config_json), config_json: undefined,
    }));
    return res.json({ worlds });
});

router.post('/worlds', authenticate, authorizePermission('worlds.manage'), idempotency, (req, res) => {
    const { worldKey, name, availability, config } = req.body ?? {};
    if (typeof worldKey !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,79}$/.test(worldKey) ||
        typeof name !== 'string' || !name.trim() || name.length > 100 || !WORLD_STATES.has(availability) ||
        !config || typeof config !== 'object' || Array.isArray(config) ||
        Buffer.byteLength(JSON.stringify(config), 'utf8') > 32768) {
        return res.status(400).json({ mensagem: 'Configuração de mundo inválida.' });
    }
    if (worldKey === 'normal') return res.status(409).json({ mensagem: 'Mundo Normal já é reservado como mundo principal.' });
    db.exec('BEGIN IMMEDIATE');
    let result;
    try {
        result = db.prepare(`INSERT INTO worlds(world_key, name, availability, config_json) VALUES(?,?,?,?)`)
            .run(worldKey, name.trim(), availability, JSON.stringify(config));
        if (availability === 'active') {
            db.prepare(`INSERT INTO player_world_progress(player_id,world_id,state,progress_json)
                SELECT p.id, ?, 'locked', '{}' FROM players p WHERE 1
                ON CONFLICT(player_id,world_id) DO NOTHING`).run(Number(result.lastInsertRowid));
        }
        db.exec('COMMIT');
    } catch (error) {
        db.exec('ROLLBACK');
        throw error;
    }
    return res.status(201).json({ world: {
        id: Number(result.lastInsertRowid), world_key: worldKey, name: name.trim(), availability, config,
    } });
});

router.put('/worlds/:worldKey/availability', authenticate, authorizePermission('worlds.manage'), idempotency, (req, res) => {
    const { availability } = req.body ?? {};
    if (!WORLD_STATES.has(availability)) return res.status(400).json({ mensagem: 'Estado de mundo inválido.' });
    const world = db.prepare('SELECT id FROM worlds WHERE world_key=?').get(req.params.worldKey);
    if (!world) return res.status(404).json({ mensagem: 'Mundo não encontrado.' });
    db.exec('BEGIN IMMEDIATE');
    try {
        db.prepare('UPDATE worlds SET availability=? WHERE id=?').run(availability, world.id);
        if (availability === 'active') {
            db.prepare(`INSERT INTO player_world_progress(player_id,world_id,state,progress_json)
                SELECT p.id,?, 'locked', '{}' FROM players p WHERE 1
                ON CONFLICT(player_id,world_id) DO NOTHING`).run(world.id);
        }
        db.exec('COMMIT');
    } catch (error) {
        db.exec('ROLLBACK');
        throw error;
    }
    return res.json({ worldKey: req.params.worldKey, availability });
});

router.put('/worlds/:worldKey/players/:playerId/progress', authenticate, authorizePermission('worlds.manage'), idempotency, (req, res) => {
    const playerId = Number(req.params.playerId);
    const { state, progress = {}, islandName } = req.body ?? {};
    if (!Number.isSafeInteger(playerId) || playerId <= 0 || !WORLD_STATES.has(state) ||
        !progress || typeof progress !== 'object' || Array.isArray(progress) ||
        Buffer.byteLength(JSON.stringify(progress), 'utf8') > 32768 ||
        (islandName !== undefined && (typeof islandName !== 'string' || !islandName.trim() || islandName.length > 100))) {
        return res.status(400).json({ mensagem: 'Progresso de mundo inválido.' });
    }
    const world = db.prepare('SELECT id, availability, config_json FROM worlds WHERE world_key=?').get(req.params.worldKey);
    if (!world) return res.status(404).json({ mensagem: 'Mundo não encontrado.' });
    const player = db.prepare('SELECT id FROM players WHERE id=?').get(playerId);
    if (!player) return res.status(404).json({ mensagem: 'Jogador não encontrado.' });
    if (state === 'active' && world.availability !== 'active') {
        return res.status(409).json({ mensagem: 'O mundo ainda não está disponível globalmente.' });
    }
    db.exec('BEGIN IMMEDIATE');
    try {
        db.prepare(`INSERT INTO player_world_progress(player_id,world_id,state,progress_json,unlocked_at,updated_at)
            VALUES(?,?,?,?,CASE WHEN ?='active' THEN CURRENT_TIMESTAMP ELSE NULL END,CURRENT_TIMESTAMP)
            ON CONFLICT(player_id,world_id) DO UPDATE SET state=excluded.state, progress_json=excluded.progress_json,
                unlocked_at=CASE WHEN excluded.state='active' THEN COALESCE(player_world_progress.unlocked_at,CURRENT_TIMESTAMP) ELSE NULL END,
                updated_at=CURRENT_TIMESTAMP`).run(playerId, world.id, state, JSON.stringify(progress), state);
        if (state === 'active') {
            const existing = db.prepare('SELECT id FROM world_islands WHERE player_id=? AND world_id=? LIMIT 1').get(playerId, world.id);
            if (!existing) {
                let chosenName = islandName;
                if (!chosenName) {
                    const cfg = JSON.parse(world.config_json);
                    chosenName = cfg.initialIslandName;
                }
                if (typeof chosenName !== 'string' || !chosenName.trim()) {
                    throw Object.assign(new Error('Nome da ilha inicial deve ser configurado antes do desbloqueio.'), { status: 400 });
                }
                db.prepare('INSERT INTO world_islands(player_id,world_id,name) VALUES(?,?,?)')
                    .run(playerId, world.id, chosenName.trim());
            }
        }
        db.exec('COMMIT');
    } catch (error) {
        db.exec('ROLLBACK');
        if (error.status === 400) return res.status(400).json({ mensagem: error.message });
        throw error;
    }
    return res.json({ playerId, worldKey: req.params.worldKey, state, progress });
});

router.get('/worlds/:worldKey/buildings', authenticate, authorizePermission('worlds.manage'), (req, res) => {
    const world = db.prepare('SELECT id FROM worlds WHERE world_key=?').get(req.params.worldKey);
    if (!world) return res.status(404).json({ mensagem: 'Mundo não encontrado.' });
    const buildings = db.prepare(`
        SELECT id, building_key, category, config_json, enabled, updated_at
        FROM world_building_catalog WHERE world_id=? ORDER BY building_key
    `).all(world.id).map(item => ({ ...item, config: JSON.parse(item.config_json), config_json: undefined }));
    return res.json({ buildings });
});

router.put('/worlds/:worldKey/buildings/:buildingKey', authenticate,
    authorizePermission('worlds.manage'), idempotency, (req, res) => {
        const { worldKey, buildingKey } = req.params;
        const { category, config, enabled = false } = req.body ?? {};
        if (!/^[a-z0-9][a-z0-9._-]{0,79}$/.test(buildingKey) ||
            typeof category !== 'string' || category.trim().length < 1 || category.length > 40 ||
            !config || typeof config !== 'object' || Array.isArray(config) ||
            typeof enabled !== 'boolean' || Buffer.byteLength(JSON.stringify(config), 'utf8') > 32768) {
            return res.status(400).json({ mensagem: 'Configuração do edifício inválida.' });
        }
        const world = db.prepare('SELECT id FROM worlds WHERE world_key=?').get(worldKey);
        if (!world) return res.status(404).json({ mensagem: 'Mundo não encontrado.' });
        db.prepare(`
            INSERT INTO world_building_catalog(world_id, building_key, category, config_json, enabled)
            VALUES(?,?,?,?,?)
            ON CONFLICT(world_id, building_key) DO UPDATE SET
                category=excluded.category, config_json=excluded.config_json,
                enabled=excluded.enabled, updated_at=CURRENT_TIMESTAMP
        `).run(world.id, buildingKey, category.trim(), JSON.stringify(config), Number(enabled));
        const building = db.prepare(`
            SELECT id, world_id, building_key, category, config_json, enabled, updated_at
            FROM world_building_catalog WHERE world_id=? AND building_key=?
        `).get(world.id, buildingKey);
        return res.status(200).json({
            building: { ...building, config: JSON.parse(building.config_json), config_json: undefined }
        });
    });

router.put('/worlds/:worldKey/settings', authenticate, authorizePermission('worlds.manage'), idempotency, (req, res) => {
    const config = req.body?.config;
    if (!config || typeof config !== 'object' || Array.isArray(config) ||
        Buffer.byteLength(JSON.stringify(config), 'utf8') > 32768) {
        return res.status(400).json({ mensagem: 'Configuração de mundo inválida.' });
    }
    if (config.layout !== undefined) {
        const { width, height } = config.layout ?? {};
        if (!Number.isSafeInteger(width) || width < 1 || !Number.isSafeInteger(height) || height < 1) {
            return res.status(400).json({ mensagem: 'Dimensões de layout inválidas.' });
        }
    }
    const world = db.prepare('SELECT id FROM worlds WHERE world_key=?').get(req.params.worldKey);
    if (!world) return res.status(404).json({ mensagem: 'Mundo não encontrado.' });
    if (config.layout !== undefined) {
        try { validateWorldLayout(world.id, config.layout); }
        catch (error) {
            if (error instanceof DomainError) return res.status(error.status).json({ code: error.code, mensagem: error.message });
            throw error;
        }
    }
    const result = db.prepare('UPDATE worlds SET config_json=? WHERE id=?').run(JSON.stringify(config), world.id);
    if (!result.changes) return res.status(404).json({ mensagem: 'Mundo não encontrado.' });
    return res.json({ worldKey: req.params.worldKey, config });
});

router.get('/worlds/:worldKey/dragons', authenticate, authorizePermission('worlds.manage'), (req, res) => {
    const world = db.prepare('SELECT id FROM worlds WHERE world_key=?').get(req.params.worldKey);
    if (!world) return res.status(404).json({ mensagem: 'Mundo n\u00e3o encontrado.' });
    const dragons = db.prepare(`SELECT id, dragon_id, catalog_key, name, elements_json, rarity, class_key,
        description, appearance_json, stats_json, enabled, updated_at
        FROM world_dragon_catalog WHERE world_id=? ORDER BY name, id`).all(world.id).map(row => ({
        ...row, elements: JSON.parse(row.elements_json), appearance: row.appearance_json ? JSON.parse(row.appearance_json) : null,
        stats: JSON.parse(row.stats_json), elements_json: undefined, appearance_json: undefined, stats_json: undefined,
    }));
    return res.json({ dragons });
});

router.put('/worlds/:worldKey/dragons/:dragonId', authenticate, authorizePermission('worlds.manage'), idempotency, (req, res) => {
    const world = db.prepare('SELECT id FROM worlds WHERE world_key=?').get(req.params.worldKey);
    const dragonId = Number(req.params.dragonId);
    if (!world) return res.status(404).json({ mensagem: 'Mundo n\u00e3o encontrado.' });
    if (!Number.isSafeInteger(dragonId) || dragonId < 1) return res.status(400).json({ mensagem: 'Identificador inv\u00e1lido.' });
    const { catalogKey, name, elements, rarity, classKey, description = null, appearance = null, stats, enabled = true } = req.body ?? {};
    if (typeof catalogKey !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,79}$/.test(catalogKey) ||
        typeof name !== 'string' || !name.trim() || name.length > 100 ||
        !Array.isArray(elements) || elements.length < 1 || elements.length > 8 ||
        elements.some(item => typeof item !== 'string' || !item.trim() || item.length > 40) ||
        typeof rarity !== 'string' || !rarity.trim() || rarity.length > 40 ||
        !(classKey === null || (typeof classKey === 'string' && classKey.length <= 80)) ||
        !(description === null || (typeof description === 'string' && description.length <= 4000)) ||
        !(appearance === null || (typeof appearance === 'object' && !Array.isArray(appearance))) ||
        !stats || typeof stats !== 'object' || Array.isArray(stats) ||
        !Number.isFinite(stats.basePower) || stats.basePower < 0 || typeof enabled !== 'boolean' ||
        Buffer.byteLength(JSON.stringify(appearance ?? {}), 'utf8') > 16384 ||
        Buffer.byteLength(JSON.stringify(stats), 'utf8') > 16384) {
        return res.status(400).json({ mensagem: 'Configura\u00e7\u00e3o de esp\u00e9cie inv\u00e1lida; informe os campos de cat\u00e1logo e basePower explicitamente.' });
    }
    const baseDragon = db.prepare('SELECT id FROM dragons WHERE id=?').get(dragonId);
    if (!baseDragon) return res.status(404).json({ mensagem: 'Esp\u00e9cie base n\u00e3o encontrada.' });
    try {
        db.exec('BEGIN IMMEDIATE');
        db.prepare(`INSERT INTO world_dragon_catalog(world_id,dragon_id,catalog_key,name,elements_json,rarity,class_key,
            description,appearance_json,stats_json,enabled) VALUES(?,?,?,?,?,?,?,?,?,?,?)
            ON CONFLICT(world_id,dragon_id) DO UPDATE SET catalog_key=excluded.catalog_key,name=excluded.name,
            elements_json=excluded.elements_json,rarity=excluded.rarity,class_key=excluded.class_key,
            description=excluded.description,appearance_json=excluded.appearance_json,stats_json=excluded.stats_json,
            enabled=excluded.enabled,updated_at=CURRENT_TIMESTAMP`).run(world.id, dragonId, catalogKey, name.trim(),
            JSON.stringify([...new Set(elements.map(item => item.trim()))]), rarity.trim(), classKey?.trim() || null,
            description, appearance === null ? null : JSON.stringify(appearance), JSON.stringify(stats), Number(enabled));
        const entry = db.prepare('SELECT id FROM world_dragon_catalog WHERE world_id=? AND dragon_id=?').get(world.id, dragonId);
        db.prepare(`INSERT INTO audit_events(actor_player_id,action,entity_type,entity_id,outcome,correlation_id,details_json)
            VALUES(?,?,?,?,?,?,?)`).run(req.usuario.id, 'world.dragon_catalog.upsert', 'world_dragon_catalog', String(entry.id),
            'success', crypto.randomUUID(), JSON.stringify({ worldKey: req.params.worldKey, dragonId, catalogKey, enabled }));
        db.exec('COMMIT');
        return res.json({ dragon: db.prepare(`SELECT id,dragon_id,catalog_key,name,elements_json,rarity,class_key,description,
            appearance_json,stats_json,enabled,updated_at FROM world_dragon_catalog WHERE id=?`).get(entry.id) });
    } catch (error) {
        if (db.isTransaction) db.exec('ROLLBACK');
        if (String(error.message).includes('UNIQUE constraint failed')) return res.status(409).json({ mensagem: 'Chave de cat\u00e1logo j\u00e1 usada neste mundo.' });
        throw error;
    }
});

router.post('/worlds/:worldKey/dragons', authenticate, authorizePermission('worlds.manage'), idempotency, (req, res) => {
    const world = db.prepare('SELECT id FROM worlds WHERE world_key=?').get(req.params.worldKey);
    if (!world) return res.status(404).json({ mensagem: 'Mundo n\u00e3o encontrado.' });
    const { catalogKey, name, elements, rarity, classKey, description, appearance, stats, enabled = true } = req.body ?? {};
    if (typeof catalogKey !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,79}$/.test(catalogKey) ||
        typeof name !== 'string' || !name.trim() || name.length > 100 ||
        !Array.isArray(elements) || elements.length < 1 || elements.length > 8 ||
        elements.some(item => typeof item !== 'string' || !item.trim() || item.length > 40) ||
        typeof rarity !== 'string' || !rarity.trim() || rarity.length > 40 ||
        typeof classKey !== 'string' || !classKey.trim() || classKey.length > 80 ||
        typeof description !== 'string' || description.length > 4000 ||
        !appearance || typeof appearance !== 'object' || Array.isArray(appearance) ||
        !stats || typeof stats !== 'object' || Array.isArray(stats) ||
        !Number.isFinite(stats.basePower) || stats.basePower < 0 || typeof enabled !== 'boolean' ||
        Buffer.byteLength(JSON.stringify(appearance), 'utf8') > 16384 || Buffer.byteLength(JSON.stringify(stats), 'utf8') > 16384) {
        return res.status(400).json({ mensagem: 'Nova esp\u00e9cie inv\u00e1lida; todos os metadados e basePower devem ser configurados explicitamente.' });
    }
    const cleanElements = [...new Set(elements.map(item => item.trim()))];
    const internalName = `dragon-one:${req.params.worldKey}:${catalogKey}`;
    let started = false;
    try {
        db.exec('BEGIN IMMEDIATE'); started = true;
        const base = db.prepare(`INSERT INTO dragons(name,element,rarity,description,base_power) VALUES(?,?,?,?,?)`)
            .run(internalName, cleanElements[0], rarity.trim(), description, stats.basePower);
        const dragonId = Number(base.lastInsertRowid);
        const insertElement = db.prepare('INSERT INTO dragon_elements(dragon_id,element) VALUES(?,?)');
        for (const element of cleanElements) insertElement.run(dragonId, element);
        const catalog = db.prepare(`INSERT INTO world_dragon_catalog(world_id,dragon_id,catalog_key,name,elements_json,rarity,
            class_key,description,appearance_json,stats_json,enabled) VALUES(?,?,?,?,?,?,?,?,?,?,?)`)
            .run(world.id, dragonId, catalogKey, name.trim(), JSON.stringify(cleanElements), rarity.trim(), classKey.trim(),
                description, JSON.stringify(appearance), JSON.stringify(stats), Number(enabled));
        db.prepare(`INSERT INTO audit_events(actor_player_id,action,entity_type,entity_id,outcome,correlation_id,details_json)
            VALUES(?,?,?,?,?,?,?)`).run(req.usuario.id, 'world.dragon_catalog.create', 'world_dragon_catalog', String(catalog.lastInsertRowid),
            'success', crypto.randomUUID(), JSON.stringify({ worldKey: req.params.worldKey, dragonId, catalogKey, enabled }));
        db.exec('COMMIT'); started = false;
        return res.status(201).json({ dragon: { id: Number(catalog.lastInsertRowid), dragon_id: dragonId, catalogKey,
            name: name.trim(), elements: cleanElements, rarity: rarity.trim(), classKey: classKey.trim(), description,
            appearance, stats, enabled } });
    } catch (error) {
        if (started) db.exec('ROLLBACK');
        if (String(error.message).includes('UNIQUE constraint failed')) return res.status(409).json({ mensagem: 'Chave de cat\u00e1logo ou identificador interno j\u00e1 existente.' });
        throw error;
    }
});

router.get('/worlds/:worldKey/breeding-recipes', authenticate, authorizePermission('worlds.manage'), (req, res) => {
    const world = db.prepare('SELECT id FROM worlds WHERE world_key=?').get(req.params.worldKey);
    if (!world) return res.status(404).json({ mensagem: 'Mundo não encontrado.' });
    const recipes = db.prepare(`SELECT id,recipe_key,parent1_dragon_id,parent2_dragon_id,breeding_seconds,
        incubation_seconds,enabled,updated_at FROM world_breeding_recipes WHERE world_id=? ORDER BY recipe_key`).all(world.id);
    const getResults = db.prepare(`SELECT offspring_dragon_id AS dragonId,weight,enabled
        FROM world_breeding_recipe_results WHERE recipe_id=? ORDER BY offspring_dragon_id`);
    return res.json({ recipes: recipes.map(recipe => ({ ...recipe, results: getResults.all(recipe.id) })) });
});

router.get('/worlds/:worldKey/evolution-rules', authenticate, authorizePermission('worlds.manage'), (req, res) => {
    const world = db.prepare('SELECT id FROM worlds WHERE world_key=?').get(req.params.worldKey);
    if (!world) return res.status(404).json({ mensagem: 'Mundo não encontrado.' });
    const rules = db.prepare(`SELECT id,rule_key,input_dragon_id,output_dragon_id,min_level,min_experience,
        result_level,result_experience,cost_json,requirements_json,enabled,updated_at
        FROM world_evolution_rules WHERE world_id=? ORDER BY rule_key`).all(world.id).map(rule => ({
        ...rule, cost: JSON.parse(rule.cost_json), requirements: JSON.parse(rule.requirements_json),
        cost_json: undefined, requirements_json: undefined,
    }));
    return res.json({ rules });
});

router.put('/worlds/:worldKey/evolution-rules/:ruleKey', authenticate,
    authorizePermission('worlds.manage'), idempotency, (req, res) => {
        const { worldKey, ruleKey } = req.params;
        const { inputDragonId, outputDragonId, minLevel, minExperience, resultLevel, resultExperience,
            cost, requirements, enabled = true } = req.body ?? {};
        const validId = value => Number.isSafeInteger(value) && value > 0;
        if (!/^[a-z0-9][a-z0-9._-]{0,79}$/.test(ruleKey) || !validId(inputDragonId) || !validId(outputDragonId) ||
            inputDragonId === outputDragonId || !Number.isSafeInteger(minLevel) || minLevel < 1 ||
            !Number.isSafeInteger(minExperience) || minExperience < 0 || !Number.isSafeInteger(resultLevel) || resultLevel < 1 ||
            !Number.isSafeInteger(resultExperience) || resultExperience < 0 || !cost || typeof cost !== 'object' || Array.isArray(cost) ||
            !requirements || typeof requirements !== 'object' || Array.isArray(requirements) ||
            Object.keys(requirements).some(key => key !== 'buildingKeys') ||
            (requirements.buildingKeys !== undefined && (!Array.isArray(requirements.buildingKeys) ||
                requirements.buildingKeys.some(key => typeof key !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,79}$/.test(key)))) ||
            Object.entries(cost).some(([item, amount]) => !/^[\p{L}\p{N}._ -]{1,80}$/u.test(item) || !Number.isSafeInteger(amount) || amount < 0) ||
            typeof enabled !== 'boolean' || Buffer.byteLength(JSON.stringify({ cost, requirements }), 'utf8') > 32768) {
            return res.status(400).json({ mensagem: 'Regra de evolução inválida; preencha critérios, resultado, custo e requisitos explicitamente.' });
        }
        const world = db.prepare('SELECT id FROM worlds WHERE world_key=?').get(worldKey);
        if (!world) return res.status(404).json({ mensagem: 'Mundo não encontrado.' });
        const available = db.prepare(`SELECT COUNT(*) n FROM world_dragon_catalog
            WHERE world_id=? AND enabled=1 AND dragon_id IN (?,?)`).get(world.id, inputDragonId, outputDragonId).n;
        if (available !== 2) return res.status(400).json({ mensagem: 'As espécies de entrada e saída precisam estar habilitadas no catálogo do mundo.' });
        try {
            db.exec('BEGIN IMMEDIATE');
            db.prepare(`INSERT INTO world_evolution_rules(world_id,rule_key,input_dragon_id,output_dragon_id,min_level,
                min_experience,result_level,result_experience,cost_json,requirements_json,enabled)
                VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(world_id,rule_key) DO UPDATE SET
                input_dragon_id=excluded.input_dragon_id,output_dragon_id=excluded.output_dragon_id,min_level=excluded.min_level,
                min_experience=excluded.min_experience,result_level=excluded.result_level,result_experience=excluded.result_experience,
                cost_json=excluded.cost_json,requirements_json=excluded.requirements_json,enabled=excluded.enabled,updated_at=CURRENT_TIMESTAMP`)
                .run(world.id, ruleKey, inputDragonId, outputDragonId, minLevel, minExperience, resultLevel, resultExperience,
                    JSON.stringify(cost), JSON.stringify(requirements), Number(enabled));
            const rule = db.prepare('SELECT id FROM world_evolution_rules WHERE world_id=? AND rule_key=?').get(world.id, ruleKey);
            db.prepare(`INSERT INTO audit_events(actor_player_id,action,entity_type,entity_id,outcome,correlation_id,details_json)
                VALUES(?,?,?,?,?,?,?)`).run(req.usuario.id, 'world.evolution_rule.upsert', 'world_evolution_rules', String(rule.id),
                'success', crypto.randomUUID(), JSON.stringify({ worldKey, ruleKey, inputDragonId, outputDragonId, enabled }));
            db.exec('COMMIT');
            return res.json({ rule: { id: rule.id, worldKey, ruleKey, inputDragonId, outputDragonId, minLevel, minExperience,
                resultLevel, resultExperience, cost, requirements, enabled } });
        } catch (error) {
            if (db.isTransaction) db.exec('ROLLBACK');
            if (String(error.message).includes('UNIQUE constraint failed')) return res.status(409).json({ mensagem: 'Chave da regra já utilizada neste mundo.' });
            throw error;
        }
    });

router.get('/worlds/:worldKey/shop-offers', authenticate, authorizePermission('worlds.manage'), (req, res) => {
    const world = db.prepare('SELECT id FROM worlds WHERE world_key=?').get(req.params.worldKey);
    if (!world) return res.status(404).json({ mensagem: 'Mundo não encontrado.' });
    const offers = db.prepare(`SELECT id,offer_key,title,reward_item_name,reward_quantity,price_json,remaining_stock,max_per_player,
        enabled,updated_at FROM world_shop_offers WHERE world_id=? ORDER BY offer_key`).all(world.id)
        .map(offer => ({ ...offer, price: JSON.parse(offer.price_json), price_json: undefined }));
    return res.json({ offers });
});

router.put('/worlds/:worldKey/shop-offers/:offerKey', authenticate, authorizePermission('worlds.manage'), idempotency, (req, res) => {
    const { worldKey, offerKey } = req.params;
    const { title, rewardItemName, rewardQuantity, price, remainingStock, maxPerPlayer, enabled = true } = req.body ?? {};
    if (!/^[a-z0-9][a-z0-9._-]{0,79}$/.test(offerKey) || typeof title !== 'string' || !title.trim() || title.length > 120 ||
        typeof rewardItemName !== 'string' || !/^[\p{L}\p{N}._ -]{1,80}$/u.test(rewardItemName) ||
        !Number.isSafeInteger(rewardQuantity) || rewardQuantity < 1 || !price || typeof price !== 'object' || Array.isArray(price) ||
        Object.entries(price).some(([item, amount]) => !/^[\p{L}\p{N}._ -]{1,80}$/u.test(item) || !Number.isSafeInteger(amount) || amount < 0) ||
        !(remainingStock === null || (Number.isSafeInteger(remainingStock) && remainingStock >= 0)) ||
        !(maxPerPlayer === null || (Number.isSafeInteger(maxPerPlayer) && maxPerPlayer > 0)) || typeof enabled !== 'boolean' ||
        Buffer.byteLength(JSON.stringify(price), 'utf8') > 16384) {
        return res.status(400).json({ mensagem: 'Oferta inválida; informe recompensa, preço, estoque e limite explicitamente.' });
    }
    const world = db.prepare('SELECT id FROM worlds WHERE world_key=?').get(worldKey);
    if (!world) return res.status(404).json({ mensagem: 'Mundo não encontrado.' });
    try {
        db.exec('BEGIN IMMEDIATE');
        db.prepare(`INSERT INTO world_shop_offers(world_id,offer_key,title,reward_item_name,reward_quantity,price_json,
            remaining_stock,max_per_player,enabled) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(world_id,offer_key) DO UPDATE SET
            title=excluded.title,reward_item_name=excluded.reward_item_name,reward_quantity=excluded.reward_quantity,
            price_json=excluded.price_json,remaining_stock=excluded.remaining_stock,max_per_player=excluded.max_per_player,
            enabled=excluded.enabled,updated_at=CURRENT_TIMESTAMP`).run(world.id, offerKey, title.trim(), rewardItemName.trim(),
            rewardQuantity, JSON.stringify(price), remainingStock, maxPerPlayer, Number(enabled));
        const offer = db.prepare('SELECT id FROM world_shop_offers WHERE world_id=? AND offer_key=?').get(world.id, offerKey);
        db.prepare(`INSERT INTO audit_events(actor_player_id,action,entity_type,entity_id,outcome,correlation_id,details_json)
            VALUES(?,?,?,?,?,?,?)`).run(req.usuario.id, 'world.shop_offer.upsert', 'world_shop_offers', String(offer.id),
            'success', crypto.randomUUID(), JSON.stringify({ worldKey, offerKey, enabled }));
        db.exec('COMMIT');
        return res.json({ offer: { id: offer.id, worldKey, offerKey, title: title.trim(), rewardItemName, rewardQuantity,
            price, remainingStock, maxPerPlayer, enabled } });
    } catch (error) {
        if (db.isTransaction) db.exec('ROLLBACK');
        if (String(error.message).includes('UNIQUE constraint failed')) return res.status(409).json({ mensagem: 'Oferta duplicada neste mundo.' });
        throw error;
    }
});

router.put('/worlds/:worldKey/breeding-recipes/:recipeKey', authenticate,
    authorizePermission('worlds.manage'), idempotency, (req, res) => {
        const { worldKey, recipeKey } = req.params;
        const { parent1DragonId, parent2DragonId, breedingSeconds, incubationSeconds, enabled = true, results } = req.body ?? {};
        const isId = value => Number.isSafeInteger(value) && value > 0;
        if (!/^[a-z0-9][a-z0-9._-]{0,79}$/.test(recipeKey) || !isId(parent1DragonId) || !isId(parent2DragonId) ||
            parent1DragonId === parent2DragonId || !Number.isSafeInteger(breedingSeconds) || breedingSeconds < 1 ||
            !Number.isSafeInteger(incubationSeconds) || incubationSeconds < 1 || typeof enabled !== 'boolean' ||
            !Array.isArray(results) || results.length < 1 || results.length > 100 ||
            results.some(item => !item || !isId(item.dragonId) || typeof item.weight !== 'number' ||
                !Number.isFinite(item.weight) || item.weight <= 0 || typeof item.enabled !== 'boolean') ||
            new Set(results.map(item => item.dragonId)).size !== results.length) {
            return res.status(400).json({ mensagem: 'Configuração de receita inválida; campos e resultados explícitos são obrigatórios.' });
        }
        const world = db.prepare('SELECT id FROM worlds WHERE world_key=?').get(worldKey);
        if (!world) return res.status(404).json({ mensagem: 'Mundo não encontrado.' });
        const available = db.prepare(`SELECT COUNT(*) n FROM world_dragon_catalog
            WHERE world_id=? AND enabled=1 AND dragon_id IN (${[parent1DragonId,parent2DragonId,...results.map(r=>r.dragonId)].map(()=>'?').join(',')})`)
            .get(world.id, parent1DragonId, parent2DragonId, ...results.map(r=>r.dragonId)).n;
        if (available !== new Set([parent1DragonId,parent2DragonId,...results.map(r=>r.dragonId)]).size)
            return res.status(400).json({ mensagem: 'Pais e resultados precisam estar habilitados no catálogo do mundo.' });
        try {
            db.exec('BEGIN IMMEDIATE');
            const recipeResult = db.prepare(`INSERT INTO world_breeding_recipes(world_id,recipe_key,parent1_dragon_id,
                parent2_dragon_id,breeding_seconds,incubation_seconds,enabled) VALUES(?,?,?,?,?,?,?)
                ON CONFLICT(world_id,recipe_key) DO UPDATE SET parent1_dragon_id=excluded.parent1_dragon_id,
                parent2_dragon_id=excluded.parent2_dragon_id,breeding_seconds=excluded.breeding_seconds,
                incubation_seconds=excluded.incubation_seconds,enabled=excluded.enabled,updated_at=CURRENT_TIMESTAMP`)
                .run(world.id, recipeKey, parent1DragonId, parent2DragonId, breedingSeconds, incubationSeconds, Number(enabled));
            const recipe = db.prepare('SELECT id FROM world_breeding_recipes WHERE world_id=? AND recipe_key=?').get(world.id, recipeKey);
            db.prepare('DELETE FROM world_breeding_recipe_results WHERE recipe_id=?').run(recipe.id);
            const insert = db.prepare(`INSERT INTO world_breeding_recipe_results(recipe_id,offspring_dragon_id,weight,enabled) VALUES(?,?,?,?)`);
            for (const item of results) insert.run(recipe.id, item.dragonId, item.weight, Number(item.enabled));
            db.prepare(`INSERT INTO audit_events(actor_player_id,action,entity_type,entity_id,outcome,correlation_id,details_json)
                VALUES(?,?,?,?,?,?,?)`).run(req.usuario.id, 'world.breeding_recipe.upsert', 'world_breeding_recipe',
                String(recipe.id), 'success', crypto.randomUUID(), JSON.stringify({ worldKey, recipeKey, results: results.length }));
            db.exec('COMMIT');
            return res.json({ recipe: { id: recipe.id, worldKey, recipeKey, parent1DragonId, parent2DragonId,
                breedingSeconds, incubationSeconds, enabled, results } });
        } catch (error) {
            if (db.isTransaction) db.exec('ROLLBACK');
            if (String(error.message).includes('UNIQUE constraint failed')) return res.status(409).json({ mensagem: 'Receita duplicada ou combinação inválida.' });
            throw error;
        }
    });

module.exports = router;
