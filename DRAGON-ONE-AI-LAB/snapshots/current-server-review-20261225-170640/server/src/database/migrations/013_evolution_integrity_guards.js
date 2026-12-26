function up(db) {
    db.exec(`
        CREATE TRIGGER evolution_history_scope_insert
        BEFORE INSERT ON dragon_evolution_history
        BEGIN
            SELECT CASE WHEN NOT EXISTS (
                SELECT 1 FROM player_dragons pd
                WHERE pd.id=NEW.player_dragon_id AND pd.player_id=NEW.player_id
                  AND pd.world_id=NEW.world_id AND pd.dragon_id=NEW.input_dragon_id
            ) THEN RAISE(ABORT,'evolution history must match current dragon ownership') END;
            SELECT CASE WHEN NOT EXISTS (
                SELECT 1 FROM world_evolution_rules r
                WHERE r.world_id=NEW.world_id AND r.rule_key=NEW.rule_key
                  AND r.input_dragon_id=NEW.input_dragon_id AND r.output_dragon_id=NEW.output_dragon_id
            ) THEN RAISE(ABORT,'evolution history must match its configured world rule') END;
        END;
        CREATE TRIGGER player_dragon_active_breeding_evolution_guard
        BEFORE UPDATE OF dragon_id ON player_dragons
        WHEN NEW.dragon_id<>OLD.dragon_id AND EXISTS (
            SELECT 1 FROM breeding_sessions bs WHERE bs.status='breeding'
              AND (bs.parent1_id=OLD.id OR bs.parent2_id=OLD.id)
        )
        BEGIN SELECT RAISE(ABORT,'cannot evolve a dragon during active breeding'); END;
        CREATE TRIGGER player_dragon_evolution_habitat_guard
        BEFORE UPDATE OF dragon_id,world_catalog_id ON player_dragons
        WHEN NEW.world_habitat_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM world_habitats h JOIN world_dragon_catalog c ON c.id=NEW.world_catalog_id
            JOIN json_each(c.elements_json) e ON e.value=h.element
            WHERE h.id=NEW.world_habitat_id AND h.player_id=NEW.player_id AND h.world_id=NEW.world_id
        )
        BEGIN SELECT RAISE(ABORT,'evolved dragon is incompatible with its assigned habitat'); END;
    `);
}

module.exports = { id: 13, name: 'evolution-integrity-guards', up };
