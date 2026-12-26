const db = require('../database/database');
const crypto = require('node:crypto');
const { recordAudit } = require('./auditService');

class DomainError extends Error {
    constructor(status, code, message) {
        super(message);
        this.status = status;
        this.code = code;
    }
}

function validatePlan(plan) {
    if (!plan || typeof plan !== 'object' || Array.isArray(plan) ||
        !Number.isSafeInteger(plan.durationSeconds) || plan.durationSeconds < 0 ||
        !plan.cost || typeof plan.cost !== 'object' || Array.isArray(plan.cost)) {
        throw new DomainError(409, 'BUILDING_NOT_CONFIGURED', 'Plano de construção não está configurado.');
    }
    for (const [resource, quantity] of Object.entries(plan.cost)) {
        if (!/^[\p{L}\p{N}._ -]{1,80}$/u.test(resource) || !Number.isSafeInteger(quantity) || quantity < 0) {
            throw new DomainError(409, 'INVALID_BUILDING_PLAN', 'Custo configurado inválido.');
        }
    }
    return plan;
}

function readyAtAfter(seconds) {
    const target = Date.now() + seconds * 1000;
    if (!Number.isFinite(target) || Math.abs(target) > 8.64e15) {
        throw new DomainError(409, 'INVALID_BUILDING_DURATION', 'Duração configurada excede o intervalo de data suportado.');
    }
    return new Date(target).toISOString();
}

function checkRequirements(requirements, island, playerId, worldId) {
    const rules = requirements ?? {};
    if (!rules || typeof rules !== 'object' || Array.isArray(rules)) {
        throw new DomainError(409, 'INVALID_BUILDING_REQUIREMENTS', 'Requisitos configurados inválidos.');
    }
    const allowed = new Set(['islandLevelMin', 'maxBuildingsPerIsland', 'buildingKeys']);
    if (Object.keys(rules).some(key => !allowed.has(key))) {
        throw new DomainError(409, 'UNSUPPORTED_BUILDING_REQUIREMENT', 'Há requisito configurado sem suporte.');
    }
    if (rules.islandLevelMin !== undefined &&
        (!Number.isSafeInteger(rules.islandLevelMin) || island.level < rules.islandLevelMin)) {
        throw new DomainError(409, 'BUILDING_REQUIREMENT_UNMET', 'Nível de ilha insuficiente.');
    }
    if (rules.maxBuildingsPerIsland !== undefined) {
        if (!Number.isSafeInteger(rules.maxBuildingsPerIsland) || rules.maxBuildingsPerIsland < 0) {
            throw new DomainError(409, 'INVALID_BUILDING_REQUIREMENTS', 'Limite configurado inválido.');
        }
        const count = db.prepare(`SELECT COUNT(*) n FROM player_buildings
            WHERE player_id=? AND world_id=? AND island_id=?`).get(playerId, worldId, island.id).n;
        if (count >= rules.maxBuildingsPerIsland) {
            throw new DomainError(409, 'BUILDING_LIMIT_REACHED', 'Limite de construções atingido.');
        }
    }
    if (rules.buildingKeys !== undefined) {
        if (!Array.isArray(rules.buildingKeys) || rules.buildingKeys.some(key => typeof key !== 'string')) {
            throw new DomainError(409, 'INVALID_BUILDING_REQUIREMENTS', 'Lista de edifícios necessários inválida.');
        }
        for (const key of rules.buildingKeys) {
            const exists = db.prepare(`SELECT 1 FROM player_buildings pb
                JOIN world_building_catalog c ON c.id=pb.catalog_id
                WHERE pb.player_id=? AND pb.world_id=? AND pb.island_id=?
                  AND c.building_key=? AND pb.state='completed' LIMIT 1`).get(playerId, worldId, island.id, key);
            if (!exists) throw new DomainError(409, 'BUILDING_REQUIREMENT_UNMET', `Construção necessária ausente: ${key}.`);
        }
    }
}

function debitCost(cost, playerId, worldId, sourceType, sourceId) {
    const get = db.prepare('SELECT quantity FROM world_inventory WHERE player_id=? AND world_id=? AND item_name=?');
    const update = db.prepare('UPDATE world_inventory SET quantity=quantity-?,updated_at=CURRENT_TIMESTAMP WHERE player_id=? AND world_id=? AND item_name=? AND quantity>=?');
    const ledger = db.prepare(`INSERT INTO world_inventory_ledger
        (player_id,world_id,item_name,delta,balance_after,source_type,source_id) VALUES(?,?,?,?,?,?,?)`);
    for (const [item, quantity] of Object.entries(cost)) {
        if ((get.get(playerId, worldId, item)?.quantity ?? 0) < quantity) {
            throw new DomainError(409, 'INSUFFICIENT_RESOURCES', `Recursos insuficientes: ${item}.`);
        }
    }
    for (const [item, quantity] of Object.entries(cost)) {
        if (quantity > 0 && update.run(quantity, playerId, worldId, item, quantity).changes !== 1) {
            throw new DomainError(409, 'INSUFFICIENT_RESOURCES', `Recursos insuficientes: ${item}.`);
        }
        if (quantity > 0) {
            const balance = get.get(playerId, worldId, item).quantity;
            ledger.run(playerId, worldId, item, -quantity, balance, sourceType, String(sourceId));
        }
    }
}

function validatePlacement(layout, position, footprint, playerId, worldId, islandId) {
    if (!layout) return;
    if (!Number.isSafeInteger(layout.width) || layout.width < 1 ||
        !Number.isSafeInteger(layout.height) || layout.height < 1 ||
        !position || !Number.isSafeInteger(position.x) || !Number.isSafeInteger(position.y) ||
        !footprint || !Number.isSafeInteger(footprint.width) || footprint.width < 1 ||
        !Number.isSafeInteger(footprint.height) || footprint.height < 1 ||
        ![undefined, 0, 90, 180, 270].includes(position.rotation)) {
        throw new DomainError(409, 'INVALID_BUILDING_LAYOUT', 'Layout, footprint ou posição não está configurado corretamente.');
    }
    const rotated = position.rotation === 90 || position.rotation === 270;
    const width = rotated ? footprint.height : footprint.width;
    const height = rotated ? footprint.width : footprint.height;
    if (position.x < 0 || position.y < 0 || position.x + width > layout.width || position.y + height > layout.height) {
        throw new DomainError(409, 'BUILDING_OUT_OF_BOUNDS', 'A construção excede os limites configurados da ilha.');
    }
    const placed = db.prepare(`SELECT pb.id, pb.position_json, c.config_json FROM player_buildings pb
        JOIN world_building_catalog c ON c.id=pb.catalog_id
        WHERE pb.player_id=? AND pb.world_id=? AND pb.island_id=? AND pb.state<>'blocked'`).all(playerId, worldId, islandId);
    for (const existing of placed) {
        let current;
        try { current = JSON.parse(existing.position_json); } catch { continue; }
        if (!Number.isSafeInteger(current.x) || !Number.isSafeInteger(current.y)) {
            throw new DomainError(409, 'BUILDING_LAYOUT_NEEDS_REPAIR', 'Há uma construção sem posição válida; reposicione-a antes de ativar o layout.');
        }
        const existingConfig = JSON.parse(existing.config_json);
        const oldFootprint = existingConfig.footprint;
        if (!oldFootprint || !Number.isSafeInteger(oldFootprint.width) || !Number.isSafeInteger(oldFootprint.height)) {
            throw new DomainError(409, 'BUILDING_LAYOUT_NEEDS_REPAIR', 'Há uma construção sem área configurada; corrija o catálogo antes de posicionar.');
        }
        const oldRotated = current.rotation === 90 || current.rotation === 270;
        const oldWidth = oldRotated ? oldFootprint.height : oldFootprint.width;
        const oldHeight = oldRotated ? oldFootprint.width : oldFootprint.height;
        if (position.x < current.x + oldWidth && position.x + width > current.x &&
            position.y < current.y + oldHeight && position.y + height > current.y) {
            throw new DomainError(409, 'BUILDING_SPACE_OCCUPIED', 'A posição escolhida já está ocupada.');
        }
    }
}

function validateWorldLayout(worldId, layout) {
    const buildings = db.prepare(`SELECT pb.id, pb.island_id, pb.position_json, c.config_json
        FROM player_buildings pb JOIN world_building_catalog c ON c.id=pb.catalog_id
        WHERE pb.world_id=? AND pb.state<>'blocked' ORDER BY pb.island_id, pb.id`).all(worldId);
    const placed = [];
    for (const building of buildings) {
        let position;
        let config;
        try { position = JSON.parse(building.position_json); config = JSON.parse(building.config_json); } catch {
            throw new DomainError(409, 'BUILDING_LAYOUT_NEEDS_REPAIR', 'Dados de posição ou catálogo inválidos.');
        }
        const footprint = config.footprint;
        if (!Number.isSafeInteger(position.x) || !Number.isSafeInteger(position.y) ||
            !footprint || !Number.isSafeInteger(footprint.width) || footprint.width < 1 ||
            !Number.isSafeInteger(footprint.height) || footprint.height < 1 ||
            ![undefined, 0, 90, 180, 270].includes(position.rotation)) {
            throw new DomainError(409, 'BUILDING_LAYOUT_NEEDS_REPAIR', 'Reposicione e configure a área de cada construção antes de ativar o layout.');
        }
        const rotated = position.rotation === 90 || position.rotation === 270;
        const width = rotated ? footprint.height : footprint.width;
        const height = rotated ? footprint.width : footprint.height;
        if (position.x < 0 || position.y < 0 || position.x + width > layout.width || position.y + height > layout.height) {
            throw new DomainError(409, 'BUILDING_OUT_OF_BOUNDS', 'O layout proposto excluiria uma construção existente.');
        }
        for (const previous of placed.filter(item => item.islandId === building.island_id)) {
            if (position.x < previous.x + previous.width && position.x + width > previous.x &&
                position.y < previous.y + previous.height && position.y + height > previous.y) {
                throw new DomainError(409, 'BUILDING_SPACE_OCCUPIED', 'O layout proposto sobrepõe construções existentes.');
            }
        }
        placed.push({ islandId: building.island_id, x: position.x, y: position.y, width, height });
    }
}

function validateHabitatSpec(config, category) {
    if (category !== 'habitat') return null;
    const habitat = config.habitat;
    if (!habitat || typeof habitat.element !== 'string' || !habitat.element.trim() ||
        !Number.isSafeInteger(habitat.capacity) || habitat.capacity < 1) {
        throw new DomainError(409, 'INVALID_HABITAT_CONFIGURATION', 'Elemento e capacidade configurados são necessários para este habitat.');
    }
    return { element: habitat.element.trim(), capacity: habitat.capacity };
}

function createHabitatForBuilding({ playerId, worldId, islandId, buildingId, config, category, buildingKey }) {
    const spec = validateHabitatSpec(config, category);
    if (!spec) return null;
    return db.prepare(`INSERT INTO world_habitats(player_id, world_id, island_id, building_id, name, element, capacity)
        VALUES(?,?,?,?,?,?,?)`).run(playerId, worldId, islandId, buildingId,
        typeof config.name === 'string' && config.name.trim() ? config.name.trim() : buildingKey, spec.element, spec.capacity);
}

function inTransaction(action) {
    db.exec('BEGIN IMMEDIATE');
    try {
        const result = action();
        db.exec('COMMIT');
        return result;
    } catch (error) {
        db.exec('ROLLBACK');
        throw error;
    }
}

function activeWorldIsland(playerId, worldKey, islandId) {
    const row = db.prepare(`SELECT w.id world_id, w.config_json, wi.id, wi.id island_id, wi.name, wi.level, wi.layout_json
        FROM worlds w JOIN player_world_progress pwp ON pwp.world_id=w.id AND pwp.player_id=? AND pwp.state='active'
        JOIN world_islands wi ON wi.world_id=w.id AND wi.player_id=pwp.player_id
        WHERE w.world_key=? AND w.availability='active' AND wi.id=?`).get(playerId, worldKey, islandId);
    if (!row) throw new DomainError(404, 'WORLD_ISLAND_NOT_FOUND', 'Ilha ativa não encontrada neste mundo.');
    return row;
}

function construct({ playerId, worldKey, islandId, buildingKey, position = {} }) {
    return inTransaction(() => {
        const island = activeWorldIsland(playerId, worldKey, islandId);
        const catalog = db.prepare(`SELECT id, category, config_json FROM world_building_catalog
            WHERE world_id=? AND building_key=? AND enabled=1`).get(island.world_id, buildingKey);
        if (!catalog) throw new DomainError(404, 'BUILDING_UNAVAILABLE', 'Construção não disponível.');
        const config = JSON.parse(catalog.config_json);
        const plan = validatePlan(config.construction);
        const habitatSpec = validateHabitatSpec(config, catalog.category);
        checkRequirements(plan.requirements, island, playerId, island.world_id);
        if (!position || typeof position !== 'object' || Array.isArray(position) || Buffer.byteLength(JSON.stringify(position)) > 2048) {
            throw new DomainError(400, 'INVALID_BUILDING_POSITION', 'Posição de construção inválida.');
        }
        validatePlacement(JSON.parse(island.config_json).layout, position, config.footprint,
            playerId, island.world_id, island.island_id);
        debitCost(plan.cost, playerId, island.world_id, 'building.construct', `${island.island_id}:${buildingKey}`);
        const readyAt = readyAtAfter(plan.durationSeconds);
        const state = plan.durationSeconds === 0 ? 'completed' : 'constructing';
        const insert = db.prepare(`INSERT INTO player_buildings
            (player_id, world_id, island_id, catalog_id, state, position_json, state_json)
            VALUES(?,?,?,?,?,?,?)`).run(playerId, island.world_id, island.island_id, catalog.id,
            state, JSON.stringify(position), JSON.stringify({ readyAt }));
        if (state === 'completed' && habitatSpec) {
            createHabitatForBuilding({ playerId, worldId: island.world_id, islandId: island.island_id,
                buildingId: Number(insert.lastInsertRowid), config, category: catalog.category, buildingKey });
        }
        return db.prepare(`SELECT id, level, state, position_json, state_json FROM player_buildings WHERE id=?`).get(Number(insert.lastInsertRowid));
    });
}

function upgrade({ playerId, worldKey, islandId, buildingId }) {
    return inTransaction(() => {
        const island = activeWorldIsland(playerId, worldKey, islandId);
        const building = db.prepare(`SELECT pb.*, c.config_json FROM player_buildings pb
            JOIN world_building_catalog c ON c.id=pb.catalog_id
            WHERE pb.id=? AND pb.player_id=? AND pb.world_id=? AND pb.island_id=?`).get(buildingId, playerId, island.world_id, island.island_id);
        if (!building) throw new DomainError(404, 'BUILDING_NOT_FOUND', 'Construção não encontrada nesta ilha.');
        if (building.state !== 'completed') throw new DomainError(409, 'BUILDING_BUSY', 'Construção não está disponível para melhoria.');
        const config = JSON.parse(building.config_json);
        const plan = validatePlan(config.upgrades?.[String(building.level + 1)]);
        checkRequirements(plan.requirements, island, playerId, island.world_id);
        let pendingCapacity = null;
        if (plan.capacity !== undefined) {
            if (!Number.isSafeInteger(plan.capacity) || plan.capacity < 1) {
                throw new DomainError(409, 'INVALID_HABITAT_CONFIGURATION', 'Capacidade de melhoria inválida.');
            }
            const habitat = db.prepare('SELECT capacity FROM world_habitats WHERE building_id=? AND player_id=?').get(buildingId, playerId);
            if (!habitat || plan.capacity < habitat.capacity) {
                throw new DomainError(409, 'INVALID_HABITAT_CONFIGURATION', 'A melhoria de capacidade deve manter ou ampliar o habitat existente.');
            }
            pendingCapacity = plan.capacity;
        }
        debitCost(plan.cost, playerId, island.world_id, 'building.upgrade', `${building.id}:${building.level + 1}`);
        const readyAt = readyAtAfter(plan.durationSeconds);
        const state = plan.durationSeconds === 0 ? 'completed' : 'upgrading';
        const level = plan.durationSeconds === 0 ? building.level + 1 : building.level;
        db.prepare(`UPDATE player_buildings SET level=?, state=?, state_json=? WHERE id=?`)
            .run(level, state, JSON.stringify({ readyAt, pendingLevel: building.level + 1, pendingCapacity }), buildingId);
        if (state === 'completed' && pendingCapacity !== null) {
            db.prepare('UPDATE world_habitats SET capacity=? WHERE building_id=?').run(pendingCapacity, buildingId);
        }
        return db.prepare('SELECT id, level, state, position_json, state_json FROM player_buildings WHERE id=?').get(buildingId);
    });
}

function collectBuildingProduction({ playerId, worldKey, islandId, buildingId }) {
    return inTransaction(() => {
        const island = activeWorldIsland(playerId, worldKey, islandId);
        const building = db.prepare(`SELECT pb.id,pb.state,pb.last_production_at,c.config_json
            FROM player_buildings pb JOIN world_building_catalog c ON c.id=pb.catalog_id
            WHERE pb.id=? AND pb.player_id=? AND pb.world_id=? AND pb.island_id=?`)
            .get(buildingId, playerId, island.world_id, island.island_id);
        if (!building) throw new DomainError(404, 'BUILDING_NOT_FOUND', 'Construção não encontrada nesta ilha.');
        if (building.state !== 'completed') throw new DomainError(409, 'BUILDING_BUSY', 'Construção não está concluída.');
        const production = JSON.parse(building.config_json).production;
        if (!production || typeof production.itemName !== 'string' || !/^[\p{L}\p{N}._ -]{1,80}$/u.test(production.itemName) ||
            !Number.isSafeInteger(production.amountPerCycle) || production.amountPerCycle < 1 ||
            !Number.isSafeInteger(production.cycleSeconds) || production.cycleSeconds < 1 ||
            !Number.isSafeInteger(production.storageCap) || production.storageCap < 1) {
            throw new DomainError(409, 'PRODUCTION_NOT_CONFIGURED', 'Produção requer item, rendimento, ciclo e capacidade explícitos.');
        }
        const storedTimestamp = building.last_production_at;
        const lastAt = Date.parse(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(storedTimestamp)
            ? `${storedTimestamp.replace(' ', 'T')}Z` : storedTimestamp);
        const now = Date.now();
        if (!Number.isFinite(lastAt)) throw new DomainError(409, 'PRODUCTION_STATE_INVALID', 'Marco de produção inválido.');
        const cycles = Math.max(0, Math.floor((now - lastAt) / (production.cycleSeconds * 1000)));
        const amount = cycles >= Math.ceil(production.storageCap / production.amountPerCycle)
            ? production.storageCap : cycles * production.amountPerCycle;
        if (amount < 1) return { buildingId, itemName: production.itemName, amount: 0,
            nextAt: new Date(lastAt + production.cycleSeconds * 1000).toISOString() };
        const advancedAt = amount >= production.storageCap
            ? now : lastAt + cycles * production.cycleSeconds * 1000;
        db.prepare(`INSERT INTO world_inventory(player_id,world_id,item_name,quantity)
            VALUES(?,?,?,?) ON CONFLICT(player_id,world_id,item_name) DO UPDATE SET
            quantity=world_inventory.quantity+excluded.quantity,updated_at=CURRENT_TIMESTAMP`)
            .run(playerId, island.world_id, production.itemName, amount);
        const balance = db.prepare('SELECT quantity FROM world_inventory WHERE player_id=? AND world_id=? AND item_name=?')
            .get(playerId, island.world_id, production.itemName).quantity;
        db.prepare(`INSERT INTO world_inventory_ledger(player_id,world_id,item_name,delta,balance_after,source_type,source_id)
            VALUES(?,?,?,?,?,'building.production',?)`).run(playerId, island.world_id, production.itemName, amount, balance, String(buildingId));
        db.prepare('UPDATE player_buildings SET last_production_at=? WHERE id=?')
            .run(new Date(advancedAt).toISOString(), buildingId);
        return { buildingId, itemName: production.itemName, amount, balance, storageCap: production.storageCap };
    });
}

function reconcileReady(playerId, worldId, correlationId = crypto.randomUUID()) {
    const ready = db.prepare(`SELECT pb.id, pb.level, pb.state, pb.state_json, pb.island_id,
        c.category, c.building_key, c.config_json FROM player_buildings pb JOIN world_building_catalog c ON c.id=pb.catalog_id
        WHERE pb.player_id=? AND pb.world_id=? AND pb.state IN ('constructing','upgrading')`).all(playerId, worldId);
    const update = db.prepare(`UPDATE player_buildings SET level=?, state='completed'
        WHERE id=? AND player_id=? AND state=?`);
    for (const building of ready) {
        let data;
        try { data = JSON.parse(building.state_json); } catch { continue; }
        if (!data.readyAt || Date.parse(data.readyAt) > Date.now()) continue;
        const level = building.state === 'upgrading' ? data.pendingLevel : building.level;
        if (!Number.isSafeInteger(level) || level < 1) continue;
        const changed = update.run(level, building.id, playerId, building.state).changes;
        if (changed) {
            if (building.state === 'constructing') {
                createHabitatForBuilding({ playerId, worldId, islandId: building.island_id,
                    buildingId: building.id, config: JSON.parse(building.config_json), category: building.category,
                    buildingKey: building.building_key });
            }
            if (building.state === 'upgrading' && Number.isSafeInteger(data.pendingCapacity)) {
                db.prepare('UPDATE world_habitats SET capacity=? WHERE building_id=?').run(data.pendingCapacity, building.id);
            }
            recordAudit({
                actorPlayerId: playerId, action: 'world.building.completed', entityType: 'player_buildings',
                entityId: building.id, outcome: 'success', correlationId,
                details: { worldId, level }
            });
        }
    }
}

module.exports = { DomainError, construct, upgrade, collectBuildingProduction, reconcileReady, validateWorldLayout };
