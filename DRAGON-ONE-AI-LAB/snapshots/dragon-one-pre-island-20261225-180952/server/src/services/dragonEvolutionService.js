const db = require('../database/database');

class EvolutionError extends Error {
    constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

function resolveWorld(playerId, worldKey) {
    const world = db.prepare(`SELECT w.id FROM worlds w JOIN player_world_progress pwp
        ON pwp.world_id=w.id AND pwp.player_id=? AND pwp.state='active'
        WHERE w.world_key=? AND w.availability='active'`).get(playerId, worldKey);
    if (!world) throw new EvolutionError(404, 'WORLD_NOT_ACTIVE', 'Mundo ativo não encontrado.');
    return world;
}

function listEvolutions(playerId, worldKey) {
    const world = resolveWorld(playerId, worldKey);
    const rows = db.prepare(`SELECT pd.id ownership_id,pd.level,pd.experience,pd.dragon_id,pd.world_habitat_id,
        input.name input_name,output.name output_name,r.rule_key,r.output_dragon_id,r.min_level,r.min_experience,
        output.elements_json output_elements_json,r.result_level,r.result_experience,r.cost_json,r.requirements_json
        FROM player_dragons pd JOIN world_dragon_catalog input ON input.id=pd.world_catalog_id AND input.world_id=pd.world_id
        JOIN world_evolution_rules r ON r.world_id=pd.world_id AND r.input_dragon_id=pd.dragon_id AND r.enabled=1
        JOIN world_dragon_catalog output ON output.world_id=r.world_id AND output.dragon_id=r.output_dragon_id AND output.enabled=1
        WHERE pd.player_id=? AND pd.world_id=? ORDER BY pd.id,r.rule_key`).all(playerId, world.id);
    return rows.map(row => {
        const cost = JSON.parse(row.cost_json);
        const requirements = JSON.parse(row.requirements_json);
        const missingResources = Object.entries(cost).filter(([item, amount]) =>
            (db.prepare('SELECT quantity FROM world_inventory WHERE player_id=? AND world_id=? AND item_name=?')
                .get(playerId, world.id, item)?.quantity ?? 0) < amount).map(([item]) => item);
        const missingBuildings = (requirements.buildingKeys || []).filter(key => !db.prepare(`SELECT 1
            FROM player_buildings pb JOIN world_building_catalog c ON c.id=pb.catalog_id
            WHERE pb.player_id=? AND pb.world_id=? AND pb.state='completed' AND c.building_key=? LIMIT 1`)
            .get(playerId, world.id, key));
        const missing = [];
        const habitat = row.world_habitat_id ? db.prepare('SELECT element FROM world_habitats WHERE id=?').get(row.world_habitat_id) : null;
        if (habitat && !JSON.parse(row.output_elements_json).includes(habitat.element)) missing.push('habitat');
        if (row.level < row.min_level) missing.push('level');
        if (row.experience < row.min_experience) missing.push('experience');
        if (missingResources.length) missing.push('resources');
        if (missingBuildings.length) missing.push('buildings');
        return { ownershipId: row.ownership_id, inputDragonId: row.dragon_id, inputName: row.input_name,
            outputDragonId: row.output_dragon_id, outputName: row.output_name, ruleKey: row.rule_key,
            minLevel: row.min_level, minExperience: row.min_experience, resultLevel: row.result_level,
            resultExperience: row.result_experience, cost, requirements, eligible: missing.length === 0,
            missing, missingResources, missingBuildings };
    });
}

function evolveDragon({ playerId, worldKey, ownershipId, ruleKey }) {
    db.exec('BEGIN IMMEDIATE');
    try {
        const world = resolveWorld(playerId, worldKey);
        const dragon = db.prepare(`SELECT pd.*, c.elements_json FROM player_dragons pd
            JOIN world_dragon_catalog c ON c.id=pd.world_catalog_id AND c.world_id=pd.world_id
            WHERE pd.id=? AND pd.player_id=? AND pd.world_id=?`).get(ownershipId, playerId, world.id);
        if (!dragon) throw new EvolutionError(404, 'DRAGON_NOT_FOUND', 'Dragão não encontrado neste mundo.');
        const breeding = db.prepare(`SELECT 1 FROM breeding_sessions WHERE status='breeding'
            AND (parent1_id=? OR parent2_id=?) LIMIT 1`).get(ownershipId, ownershipId);
        if (breeding) throw new EvolutionError(409, 'DRAGON_BUSY', 'Dragão não pode evoluir durante reprodução ativa.');
        const rule = db.prepare(`SELECT * FROM world_evolution_rules
            WHERE world_id=? AND rule_key=? AND input_dragon_id=? AND enabled=1`).get(world.id, ruleKey, dragon.dragon_id);
        if (!rule) throw new EvolutionError(409, 'EVOLUTION_UNAVAILABLE', 'Não há evolução configurada para este dragão.');
        if (dragon.level < rule.min_level || dragon.experience < rule.min_experience)
            throw new EvolutionError(409, 'EVOLUTION_REQUIREMENT_UNMET', 'Nível ou experiência necessários ainda não foram alcançados.');
        const cost = JSON.parse(rule.cost_json);
        const requirements = JSON.parse(rule.requirements_json);
        for (const [item, amount] of Object.entries(cost)) {
            const balance = db.prepare('SELECT quantity FROM world_inventory WHERE player_id=? AND world_id=? AND item_name=?')
                .get(playerId, world.id, item)?.quantity ?? 0;
            if (balance < amount) throw new EvolutionError(409, 'INSUFFICIENT_RESOURCES', `Recursos insuficientes: ${item}.`);
        }
        for (const key of requirements.buildingKeys || []) {
            const exists = db.prepare(`SELECT 1 FROM player_buildings pb JOIN world_building_catalog c ON c.id=pb.catalog_id
                WHERE pb.player_id=? AND pb.world_id=? AND pb.state='completed' AND c.building_key=? LIMIT 1`)
                .get(playerId, world.id, key);
            if (!exists) throw new EvolutionError(409, 'EVOLUTION_REQUIREMENT_UNMET', `Construção necessária ausente: ${key}.`);
        }
        const target = db.prepare(`SELECT id,elements_json FROM world_dragon_catalog
            WHERE world_id=? AND dragon_id=? AND enabled=1`).get(world.id, rule.output_dragon_id);
        if (!target) throw new EvolutionError(409, 'EVOLUTION_TARGET_UNAVAILABLE', 'Espécie de destino indisponível neste mundo.');
        if (dragon.world_habitat_id) {
            const habitat = db.prepare('SELECT element FROM world_habitats WHERE id=? AND player_id=? AND world_id=?')
                .get(dragon.world_habitat_id, playerId, world.id);
            if (habitat && !JSON.parse(target.elements_json).includes(habitat.element))
                throw new EvolutionError(409, 'EVOLUTION_HABITAT_INCOMPATIBLE', 'A evolução não é compatível com o habitat atual. Mova o dragão antes de evoluí-lo.');
        }
        const getBalance = db.prepare('SELECT quantity FROM world_inventory WHERE player_id=? AND world_id=? AND item_name=?');
        const spend = db.prepare(`UPDATE world_inventory SET quantity=quantity-?,updated_at=CURRENT_TIMESTAMP
            WHERE player_id=? AND world_id=? AND item_name=? AND quantity>=?`);
        for (const [item, amount] of Object.entries(cost)) {
            if (amount === 0) continue;
            if (spend.run(amount, playerId, world.id, item, amount).changes !== 1)
                throw new EvolutionError(409, 'INSUFFICIENT_RESOURCES', `Recursos insuficientes: ${item}.`);
            const balance = getBalance.get(playerId, world.id, item).quantity;
            db.prepare(`INSERT INTO world_inventory_ledger(player_id,world_id,item_name,delta,balance_after,source_type,source_id)
                VALUES(?,?,?,?,?,'dragon.evolution',?)`).run(playerId, world.id, item, -amount, balance, String(ownershipId));
        }
        db.prepare(`INSERT INTO dragon_evolution_history(player_id,player_dragon_id,world_id,rule_key,input_dragon_id,
            output_dragon_id,before_level,before_experience,after_level,after_experience,cost_snapshot_json,requirements_snapshot_json)
            VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(playerId, ownershipId, world.id, ruleKey, dragon.dragon_id,
            rule.output_dragon_id, dragon.level, dragon.experience, rule.result_level, rule.result_experience,
            rule.cost_json, rule.requirements_json);
        db.prepare(`UPDATE player_dragons SET dragon_id=?,world_catalog_id=?,level=?,experience=?
            WHERE id=? AND player_id=? AND world_id=?`).run(rule.output_dragon_id, target.id, rule.result_level,
            rule.result_experience, ownershipId, playerId, world.id);
        db.prepare(`INSERT INTO audit_events(actor_player_id,action,entity_type,entity_id,outcome,correlation_id,details_json)
            VALUES(?,?,?,?,?,?,?)`).run(playerId, 'dragon.evolution', 'player_dragons', String(ownershipId), 'success',
            require('node:crypto').randomUUID(), JSON.stringify({ worldKey, ruleKey, inputDragonId: dragon.dragon_id,
                outputDragonId: rule.output_dragon_id }));
        db.exec('COMMIT');
        return { ownershipId, worldKey, ruleKey, dragonId: rule.output_dragon_id, catalogId: target.id,
            level: rule.result_level, experience: rule.result_experience, cost };
    } catch (error) {
        if (db.isTransaction) db.exec('ROLLBACK');
        throw error;
    }
}

module.exports = { EvolutionError, listEvolutions, evolveDragon };
