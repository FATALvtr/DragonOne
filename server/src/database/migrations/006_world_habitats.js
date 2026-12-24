function up(db) {
    db.exec(`
        CREATE TABLE world_habitats (
            id INTEGER PRIMARY KEY,
            player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
            world_id INTEGER NOT NULL REFERENCES worlds(id),
            island_id INTEGER NOT NULL REFERENCES world_islands(id) ON DELETE CASCADE,
            building_id INTEGER UNIQUE REFERENCES player_buildings(id) ON DELETE CASCADE,
            legacy_habitat_id INTEGER UNIQUE REFERENCES habitats(id),
            name TEXT NOT NULL,
            element TEXT NOT NULL,
            capacity INTEGER NOT NULL CHECK(capacity >= 1),
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(id, player_id, world_id),
            FOREIGN KEY(island_id, player_id) REFERENCES world_islands(id, player_id)
        );
        CREATE INDEX world_habitats_scope ON world_habitats(player_id, world_id, island_id);

        ALTER TABLE player_dragons ADD COLUMN world_id INTEGER REFERENCES worlds(id);
        ALTER TABLE player_dragons ADD COLUMN world_habitat_id INTEGER REFERENCES world_habitats(id);

        UPDATE player_dragons SET world_id=(SELECT id FROM worlds WHERE world_key='normal');
        INSERT INTO world_habitats(player_id, world_id, island_id, legacy_habitat_id, name, element, capacity)
        SELECT i.player_id, wi.world_id, wi.id, h.id, h.name, h.element, h.capacity
        FROM habitats h JOIN islands i ON i.id=h.island_id
        JOIN world_islands wi ON wi.legacy_island_id=i.id;
        UPDATE player_dragons SET world_habitat_id=(
            SELECT wh.id FROM world_habitats wh WHERE wh.legacy_habitat_id=player_dragons.habitat_id
        ) WHERE habitat_id IS NOT NULL;

        CREATE TRIGGER player_dragons_default_world
        AFTER INSERT ON player_dragons WHEN NEW.world_id IS NULL
        BEGIN
            UPDATE player_dragons SET world_id=(SELECT id FROM worlds WHERE world_key='normal') WHERE id=NEW.id;
        END;

        CREATE TRIGGER player_dragons_world_habitat_insert
        BEFORE INSERT ON player_dragons WHEN NEW.world_habitat_id IS NOT NULL
        BEGIN
            SELECT CASE WHEN NOT EXISTS (
                SELECT 1 FROM world_habitats wh
                WHERE wh.id=NEW.world_habitat_id AND wh.player_id=NEW.player_id AND wh.world_id=NEW.world_id
            ) THEN RAISE(ABORT, 'world habitat must match player and world') END;
            SELECT CASE WHEN (
                SELECT COUNT(*) FROM player_dragons pd WHERE pd.world_habitat_id=NEW.world_habitat_id
            ) >= (SELECT capacity FROM world_habitats WHERE id=NEW.world_habitat_id)
            THEN RAISE(ABORT, 'world habitat capacity reached') END;
        END;

        CREATE TRIGGER player_dragons_world_habitat_update
        BEFORE UPDATE OF world_habitat_id, player_id, world_id ON player_dragons
        WHEN NEW.world_habitat_id IS NOT NULL
        BEGIN
            SELECT CASE WHEN NOT EXISTS (
                SELECT 1 FROM world_habitats wh
                WHERE wh.id=NEW.world_habitat_id AND wh.player_id=NEW.player_id AND wh.world_id=NEW.world_id
            ) THEN RAISE(ABORT, 'world habitat must match player and world') END;
            SELECT CASE WHEN (
                SELECT COUNT(*) FROM player_dragons pd WHERE pd.world_habitat_id=NEW.world_habitat_id AND pd.id<>NEW.id
            ) >= (SELECT capacity FROM world_habitats WHERE id=NEW.world_habitat_id)
            THEN RAISE(ABORT, 'world habitat capacity reached') END;
        END;

        CREATE TRIGGER player_buildings_scope_insert
        BEFORE INSERT ON player_buildings
        BEGIN
            SELECT CASE WHEN NOT EXISTS (
                SELECT 1 FROM world_islands wi JOIN world_building_catalog c ON c.world_id=wi.world_id
                WHERE wi.id=NEW.island_id AND wi.player_id=NEW.player_id AND wi.world_id=NEW.world_id
                  AND c.id=NEW.catalog_id
            ) THEN RAISE(ABORT, 'building must match player, island, and world') END;
        END;
        CREATE TRIGGER world_habitats_scope_insert
        BEFORE INSERT ON world_habitats
        BEGIN
            SELECT CASE WHEN NOT EXISTS (
                SELECT 1 FROM world_islands wi WHERE wi.id=NEW.island_id
                  AND wi.player_id=NEW.player_id AND wi.world_id=NEW.world_id
            ) THEN RAISE(ABORT, 'habitat must match player, island, and world') END;
        END;
        CREATE TRIGGER world_habitats_capacity_update
        BEFORE UPDATE OF capacity ON world_habitats
        WHEN NEW.capacity < (SELECT COUNT(*) FROM player_dragons WHERE world_habitat_id=OLD.id)
        BEGIN
            SELECT RAISE(ABORT, 'world habitat capacity below occupancy');
        END;
    `);
}

module.exports = { id: 6, name: 'world-scoped-habitats', up };
