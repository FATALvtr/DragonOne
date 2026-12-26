function up(db) {
    db.exec(`
        CREATE TABLE world_dragon_catalog (
            id INTEGER PRIMARY KEY,
            world_id INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
            dragon_id INTEGER NOT NULL REFERENCES dragons(id),
            catalog_key TEXT NOT NULL,
            name TEXT NOT NULL,
            elements_json TEXT NOT NULL CHECK(json_valid(elements_json)),
            rarity TEXT NOT NULL,
            class_key TEXT,
            description TEXT,
            appearance_json TEXT CHECK(appearance_json IS NULL OR json_valid(appearance_json)),
            stats_json TEXT NOT NULL CHECK(json_valid(stats_json)),
            enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(world_id, catalog_key),
            UNIQUE(world_id, dragon_id),
            UNIQUE(id, world_id)
        );

        INSERT INTO world_dragon_catalog(world_id, dragon_id, catalog_key, name, elements_json,
            rarity, description, stats_json)
        SELECT w.id, d.id, 'legacy-' || d.id, d.name,
            COALESCE((SELECT json_group_array(element) FROM dragon_elements WHERE dragon_id=d.id), json_array(d.element)),
            d.rarity, d.description, json_object('basePower', d.base_power)
        FROM dragons d CROSS JOIN worlds w WHERE w.world_key='normal';

        ALTER TABLE player_dragons ADD COLUMN world_catalog_id INTEGER REFERENCES world_dragon_catalog(id);
        UPDATE player_dragons SET world_catalog_id=(
            SELECT c.id FROM world_dragon_catalog c
            WHERE c.world_id=player_dragons.world_id AND c.dragon_id=player_dragons.dragon_id
        );

        CREATE TRIGGER player_dragons_default_catalog_insert
        AFTER INSERT ON player_dragons WHEN NEW.world_id IS NOT NULL AND NEW.world_catalog_id IS NULL
        BEGIN
            UPDATE player_dragons SET world_catalog_id=(
                SELECT c.id FROM world_dragon_catalog c
                WHERE c.world_id=NEW.world_id AND c.dragon_id=NEW.dragon_id
            ) WHERE id=NEW.id;
        END;
        CREATE TRIGGER player_dragons_default_catalog_world_update
        AFTER UPDATE OF world_id ON player_dragons WHEN NEW.world_catalog_id IS NULL
        BEGIN
            UPDATE player_dragons SET world_catalog_id=(
                SELECT c.id FROM world_dragon_catalog c
                WHERE c.world_id=NEW.world_id AND c.dragon_id=NEW.dragon_id
            ) WHERE id=NEW.id;
        END;
        CREATE TRIGGER player_dragons_catalog_scope_insert
        BEFORE INSERT ON player_dragons WHEN NEW.world_catalog_id IS NOT NULL
        BEGIN
            SELECT CASE WHEN NOT EXISTS (
                SELECT 1 FROM world_dragon_catalog c WHERE c.id=NEW.world_catalog_id
                  AND c.world_id=NEW.world_id AND c.dragon_id=NEW.dragon_id
            ) THEN RAISE(ABORT, 'dragon catalog entry must match world and dragon') END;
        END;
        CREATE TRIGGER player_dragons_catalog_scope_update
        BEFORE UPDATE OF world_catalog_id, world_id, dragon_id ON player_dragons WHEN NEW.world_catalog_id IS NOT NULL
        BEGIN
            SELECT CASE WHEN NOT EXISTS (
                SELECT 1 FROM world_dragon_catalog c WHERE c.id=NEW.world_catalog_id
                  AND c.world_id=NEW.world_id AND c.dragon_id=NEW.dragon_id
            ) THEN RAISE(ABORT, 'dragon catalog entry must match world and dragon') END;
        END;
    `);
}

module.exports = { id: 7, name: 'world-dragon-catalog', up };
