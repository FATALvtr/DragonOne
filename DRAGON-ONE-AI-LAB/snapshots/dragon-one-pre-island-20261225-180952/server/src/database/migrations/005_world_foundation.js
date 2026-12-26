function up(db) {
    db.exec(`
        CREATE TABLE worlds (
            id INTEGER PRIMARY KEY,
            world_key TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            availability TEXT NOT NULL CHECK (availability IN ('active','locked','temporarily_unavailable','future')),
            config_json TEXT NOT NULL DEFAULT '{}',
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE player_world_progress (
            id INTEGER PRIMARY KEY,
            player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
            world_id INTEGER NOT NULL REFERENCES worlds(id),
            state TEXT NOT NULL CHECK (state IN ('active','locked','temporarily_unavailable','future')),
            progress_json TEXT NOT NULL DEFAULT '{}',
            unlocked_at TEXT,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(player_id, world_id)
        );

        CREATE TABLE world_islands (
            id INTEGER PRIMARY KEY,
            player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
            world_id INTEGER NOT NULL REFERENCES worlds(id),
            name TEXT NOT NULL,
            level INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1),
            legacy_island_id INTEGER UNIQUE REFERENCES islands(id),
            layout_json TEXT NOT NULL DEFAULT '{}',
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(id, player_id)
        );
        CREATE INDEX world_islands_owner_world ON world_islands(player_id, world_id);

        CREATE TABLE world_building_catalog (
            id INTEGER PRIMARY KEY,
            world_id INTEGER NOT NULL REFERENCES worlds(id),
            building_key TEXT NOT NULL,
            category TEXT NOT NULL,
            config_json TEXT NOT NULL,
            enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(world_id, building_key)
        );

        CREATE TABLE player_buildings (
            id INTEGER PRIMARY KEY,
            player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
            world_id INTEGER NOT NULL REFERENCES worlds(id),
            island_id INTEGER NOT NULL REFERENCES world_islands(id) ON DELETE CASCADE,
            catalog_id INTEGER NOT NULL REFERENCES world_building_catalog(id),
            level INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1),
            state TEXT NOT NULL CHECK (state IN ('constructing','completed','upgrading','blocked')),
            position_json TEXT NOT NULL DEFAULT '{}',
            state_json TEXT NOT NULL DEFAULT '{}',
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(island_id, player_id) REFERENCES world_islands(id, player_id)
        );
        CREATE INDEX player_buildings_scope ON player_buildings(player_id, world_id, island_id);

        INSERT INTO worlds(world_key, name, availability, config_json)
        VALUES ('normal', 'Mundo Normal', 'active', '{"primary":true}');

        INSERT INTO player_world_progress(player_id, world_id, state, progress_json, unlocked_at)
        SELECT p.id, w.id, 'active', '{}', CURRENT_TIMESTAMP
        FROM players p CROSS JOIN worlds w WHERE w.world_key = 'normal';

        INSERT INTO world_islands(player_id, world_id, name, level, legacy_island_id)
        SELECT i.player_id, w.id, i.name, i.level, i.id
        FROM islands i CROSS JOIN worlds w WHERE w.world_key = 'normal';
    `);
}

module.exports = { id: 5, name: 'worlds-islands-buildings-foundation', up };
