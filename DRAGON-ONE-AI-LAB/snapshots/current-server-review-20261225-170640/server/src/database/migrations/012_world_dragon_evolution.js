function up(db) {
    db.exec(`
        CREATE TABLE world_evolution_rules (
            id INTEGER PRIMARY KEY,
            world_id INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
            rule_key TEXT NOT NULL,
            input_dragon_id INTEGER NOT NULL REFERENCES dragons(id),
            output_dragon_id INTEGER NOT NULL REFERENCES dragons(id),
            min_level INTEGER NOT NULL CHECK(min_level>=1),
            min_experience INTEGER NOT NULL CHECK(min_experience>=0),
            result_level INTEGER NOT NULL CHECK(result_level>=1),
            result_experience INTEGER NOT NULL CHECK(result_experience>=0),
            cost_json TEXT NOT NULL CHECK(json_valid(cost_json)),
            requirements_json TEXT NOT NULL CHECK(json_valid(requirements_json)),
            enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CHECK(input_dragon_id<>output_dragon_id),
            UNIQUE(world_id,rule_key)
        );
        CREATE INDEX idx_world_evolution_input ON world_evolution_rules(world_id,input_dragon_id,enabled);
        CREATE TABLE dragon_evolution_history (
            id INTEGER PRIMARY KEY,
            player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE RESTRICT,
            player_dragon_id INTEGER NOT NULL REFERENCES player_dragons(id) ON DELETE RESTRICT,
            world_id INTEGER NOT NULL REFERENCES worlds(id) ON DELETE RESTRICT,
            rule_key TEXT NOT NULL,
            input_dragon_id INTEGER NOT NULL REFERENCES dragons(id) ON DELETE RESTRICT,
            output_dragon_id INTEGER NOT NULL REFERENCES dragons(id) ON DELETE RESTRICT,
            before_level INTEGER NOT NULL,
            before_experience INTEGER NOT NULL,
            after_level INTEGER NOT NULL,
            after_experience INTEGER NOT NULL,
            cost_snapshot_json TEXT NOT NULL CHECK(json_valid(cost_snapshot_json)),
            requirements_snapshot_json TEXT NOT NULL CHECK(json_valid(requirements_snapshot_json)),
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX idx_evolution_history_player ON dragon_evolution_history(player_id,world_id,created_at);
        CREATE TRIGGER evolution_rule_catalog_insert BEFORE INSERT ON world_evolution_rules BEGIN
            SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM world_dragon_catalog c
                WHERE c.world_id=NEW.world_id AND c.dragon_id=NEW.input_dragon_id)
              OR NOT EXISTS(SELECT 1 FROM world_dragon_catalog c
                WHERE c.world_id=NEW.world_id AND c.dragon_id=NEW.output_dragon_id)
            THEN RAISE(ABORT,'evolution species must exist in world catalog') END;
        END;
        CREATE TRIGGER evolution_rule_catalog_update BEFORE UPDATE OF world_id,input_dragon_id,output_dragon_id
            ON world_evolution_rules BEGIN
            SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM world_dragon_catalog c
                WHERE c.world_id=NEW.world_id AND c.dragon_id=NEW.input_dragon_id)
              OR NOT EXISTS(SELECT 1 FROM world_dragon_catalog c
                WHERE c.world_id=NEW.world_id AND c.dragon_id=NEW.output_dragon_id)
            THEN RAISE(ABORT,'evolution species must exist in world catalog') END;
        END;
        CREATE TRIGGER evolution_history_no_update BEFORE UPDATE ON dragon_evolution_history
            BEGIN SELECT RAISE(ABORT,'evolution history is append-only'); END;
        CREATE TRIGGER evolution_history_no_delete BEFORE DELETE ON dragon_evolution_history
            BEGIN SELECT RAISE(ABORT,'evolution history is append-only'); END;
    `);
}

module.exports = { id: 12, name: 'world-dragon-evolution', up };
