const express = require('express');
const router = express.Router();
const db = require('../database/database');
const authenticate = require('../middleware/authMiddleware');
const idempotency = require('../middleware/idempotency');
const { DomainError, construct, upgrade, collectBuildingProduction, reconcileReady } = require('../services/worldBuildingService');

function respondDomainError(error, res, next) {
    if (!(error instanceof DomainError)) return next(error);
    return res.status(error.status).json({ code: error.code, mensagem: error.message });
}

router.get('/', authenticate, (req, res) => {
    const worlds = db.prepare(`
        SELECT w.world_key, w.name, w.availability,
               CASE WHEN w.availability<>'active' THEN w.availability ELSE COALESCE(pwp.state,'locked') END AS player_state,
               pwp.progress_json, pwp.unlocked_at
        FROM worlds w
        LEFT JOIN player_world_progress pwp
          ON pwp.world_id = w.id AND pwp.player_id = ?
        ORDER BY w.id
    `).all(req.usuario.id);
    return res.json({ worlds });
});

router.get('/:worldKey/dragon-catalog', authenticate, (req, res) => {
    const world = db.prepare(`SELECT w.id FROM worlds w
        JOIN player_world_progress pwp ON pwp.world_id=w.id AND pwp.player_id=? AND pwp.state='active'
        WHERE w.world_key=? AND w.availability='active'`).get(req.usuario.id, req.params.worldKey);
    if (!world) return res.status(404).json({ mensagem: 'Mundo ativo n\u00e3o encontrado.' });
    const dragons = db.prepare(`SELECT c.id, c.dragon_id, c.catalog_key, c.name, c.elements_json, c.rarity,
        c.class_key, c.description, c.appearance_json, c.stats_json,
        EXISTS(SELECT 1 FROM player_dragons pd WHERE pd.player_id=? AND pd.world_id=c.world_id
            AND pd.world_catalog_id=c.id) AS discovered
        FROM world_dragon_catalog c WHERE c.world_id=? AND (c.enabled=1 OR EXISTS(
            SELECT 1 FROM player_dragons pd WHERE pd.player_id=? AND pd.world_id=c.world_id AND pd.world_catalog_id=c.id))
        ORDER BY c.name, c.id`).all(req.usuario.id, world.id, req.usuario.id).map(row => ({
        ...row, elements: JSON.parse(row.elements_json), appearance: row.appearance_json ? JSON.parse(row.appearance_json) : null,
        stats: JSON.parse(row.stats_json), discovered: Boolean(row.discovered),
        elements_json: undefined, appearance_json: undefined, stats_json: undefined,
    }));
    return res.json({ worldKey: req.params.worldKey, total: dragons.length,
        discovered: dragons.filter(item => item.discovered).length, dragons });
});

router.get('/:worldKey', authenticate, (req, res) => {
    const world = db.prepare(`
        SELECT w.id, w.world_key, w.name, w.availability, w.config_json,
               CASE WHEN w.availability<>'active' THEN w.availability ELSE COALESCE(pwp.state,'locked') END AS player_state,
               pwp.progress_json, pwp.unlocked_at
        FROM worlds w
        LEFT JOIN player_world_progress pwp
          ON pwp.world_id = w.id AND pwp.player_id = ?
        WHERE w.world_key = ?
    `).get(req.usuario.id, req.params.worldKey);
    if (!world) return res.status(404).json({ mensagem: 'Mundo não encontrado.' });

    let island = null;
    let buildings = [];
    let habitats = [];
    let availableBuildings = [];
    if (world.player_state === 'active') {
        island = db.prepare(`
            SELECT id, name, level, layout_json, created_at
            FROM world_islands WHERE player_id = ? AND world_id = ? ORDER BY id LIMIT 1
        `).get(req.usuario.id, world.id) || null;
        if (island) {
            reconcileReady(req.usuario.id, world.id, req.correlationId);
            buildings = db.prepare(`
                SELECT pb.id, pb.level, pb.state, pb.position_json, pb.state_json,
                       c.building_key, c.category, c.config_json
                FROM player_buildings pb
                JOIN world_building_catalog c ON c.id = pb.catalog_id
                WHERE pb.player_id = ? AND pb.world_id = ? AND pb.island_id = ?
                ORDER BY pb.id
            `).all(req.usuario.id, world.id, island.id);
            habitats = db.prepare(`
                SELECT wh.id, wh.name, wh.element, wh.capacity, wh.created_at,
                       COUNT(pd.id) AS dragons_count, pb.id AS building_id, c.building_key
                FROM world_habitats wh
                LEFT JOIN player_dragons pd ON pd.world_habitat_id=wh.id
                LEFT JOIN player_buildings pb ON pb.id=wh.building_id
                LEFT JOIN world_building_catalog c ON c.id=pb.catalog_id
                WHERE wh.player_id=? AND wh.world_id=? AND wh.island_id=?
                GROUP BY wh.id ORDER BY wh.id
            `).all(req.usuario.id, world.id, island.id);
        }
        availableBuildings = db.prepare(`
            SELECT building_key, category, config_json FROM world_building_catalog
            WHERE world_id=? AND enabled=1 ORDER BY category, building_key
        `).all(world.id);
    }
    return res.json({
        world: { ...world, config: JSON.parse(world.config_json), config_json: undefined,
            progress: world.progress_json ? JSON.parse(world.progress_json) : null,
            progress_json: undefined },
        island,
        habitats,
        availableBuildings: availableBuildings.map(({ config_json, ...item }) => ({ ...item, config: JSON.parse(config_json) })),
        buildings: buildings.map(({ config_json, position_json, state_json, ...building }) => ({
            ...building, config: JSON.parse(config_json), position: JSON.parse(position_json), stateData: JSON.parse(state_json)
        }))
    });
});

router.patch('/:worldKey/dragons/:ownershipId/habitat', authenticate, idempotency, (req, res, next) => {
    const ownershipId = Number(req.params.ownershipId);
    const habitatId = req.body?.habitatId;
    if (!Number.isSafeInteger(ownershipId) || ownershipId <= 0 ||
        (habitatId !== null && (!Number.isSafeInteger(habitatId) || habitatId <= 0))) {
        return res.status(400).json({ mensagem: 'Dragão ou habitat inválido.' });
    }
    const world = db.prepare(`SELECT w.id FROM worlds w
        JOIN player_world_progress pwp ON pwp.world_id=w.id AND pwp.player_id=? AND pwp.state='active'
        WHERE w.world_key=? AND w.availability='active'`).get(req.usuario.id, req.params.worldKey);
    if (!world) return res.status(404).json({ mensagem: 'Mundo ativo não encontrado.' });
    const dragon = db.prepare('SELECT id, dragon_id, world_habitat_id FROM player_dragons WHERE id=? AND player_id=? AND world_id=?')
        .get(ownershipId, req.usuario.id, world.id);
    if (!dragon) return res.status(404).json({ mensagem: 'Dragão não encontrado neste mundo.' });
    if (habitatId === null) {
        db.prepare('UPDATE player_dragons SET habitat_id=NULL, world_habitat_id=NULL WHERE id=? AND player_id=? AND world_id=?')
            .run(ownershipId, req.usuario.id, world.id);
        return res.json({ habitat: null });
    }
    const habitat = db.prepare(`SELECT id, element, capacity FROM world_habitats
        WHERE id=? AND player_id=? AND world_id=?`).get(habitatId, req.usuario.id, world.id);
    if (!habitat) return res.status(404).json({ mensagem: 'Habitat não encontrado neste mundo.' });
    const compatible = db.prepare(`SELECT 1 FROM dragon_elements WHERE dragon_id=? AND element=?`)
        .get(dragon.dragon_id, habitat.element);
    if (!compatible) return res.status(409).json({ code: 'INCOMPATIBLE_HABITAT', mensagem: 'Elemento do dragão incompatível com o habitat.' });
    try {
        db.prepare('UPDATE player_dragons SET habitat_id=NULL, world_habitat_id=? WHERE id=? AND player_id=? AND world_id=?')
            .run(habitat.id, ownershipId, req.usuario.id, world.id);
        const occupied = db.prepare('SELECT COUNT(*) n FROM player_dragons WHERE world_habitat_id=?').get(habitat.id).n;
        return res.json({ habitat: { id: habitat.id, dragons_count: occupied, capacity: habitat.capacity } });
    } catch (error) {
        if (String(error.message).includes('capacity reached')) {
            return res.status(409).json({ code: 'HABITAT_FULL', mensagem: 'Este habitat está cheio.' });
        }
        return next(error);
    }
});

router.post('/:worldKey/islands/:islandId/buildings', authenticate, idempotency, (req, res, next) => {
    const islandId = Number(req.params.islandId);
    const buildingKey = req.body?.buildingKey;
    if (!Number.isSafeInteger(islandId) || islandId <= 0 || typeof buildingKey !== 'string') {
        return res.status(400).json({ mensagem: 'Ilha ou construção inválida.' });
    }
    try {
        const building = construct({ playerId: req.usuario.id, worldKey: req.params.worldKey,
            islandId, buildingKey, position: req.body.position });
        return res.status(201).json({ building: {
            id: building.id, level: building.level, state: building.state,
            position: JSON.parse(building.position_json), stateData: JSON.parse(building.state_json)
        } });
    } catch (error) { return respondDomainError(error, res, next); }
});

router.post('/:worldKey/islands/:islandId/buildings/:buildingId/upgrade', authenticate, idempotency, (req, res, next) => {
    const islandId = Number(req.params.islandId);
    const buildingId = Number(req.params.buildingId);
    if (![islandId, buildingId].every(value => Number.isSafeInteger(value) && value > 0)) {
        return res.status(400).json({ mensagem: 'Identificadores inválidos.' });
    }
    try {
        const building = upgrade({ playerId: req.usuario.id, worldKey: req.params.worldKey, islandId, buildingId });
        return res.json({ building: {
            id: building.id, level: building.level, state: building.state,
            position: JSON.parse(building.position_json), stateData: JSON.parse(building.state_json)
        } });
    } catch (error) { return respondDomainError(error, res, next); }
});

router.post('/:worldKey/islands/:islandId/buildings/:buildingId/collect', authenticate, idempotency, (req, res, next) => {
    const islandId = Number(req.params.islandId);
    const buildingId = Number(req.params.buildingId);
    if (![islandId, buildingId].every(value => Number.isSafeInteger(value) && value > 0))
        return res.status(400).json({ mensagem: 'Identificadores inválidos.' });
    try {
        const production = collectBuildingProduction({ playerId: req.usuario.id, worldKey: req.params.worldKey, islandId, buildingId });
        return res.json({ production });
    } catch (error) { return respondDomainError(error, res, next); }
});

module.exports = router;
