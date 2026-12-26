function up(db) {
    const invalid = db.prepare(`SELECT COUNT(*) n FROM breeding_sessions bs
        JOIN player_dragons p1 ON p1.id=bs.parent1_id JOIN player_dragons p2 ON p2.id=bs.parent2_id
        WHERE p1.player_id<>bs.player_id OR p2.player_id<>bs.player_id
          OR p1.world_id IS NULL OR p2.world_id IS NULL OR p1.world_id<>p2.world_id`).get().n;
    if (invalid) throw new Error(`Cannot scope breeding migration: ${invalid} session(s) have mismatched owners/worlds.`);

    db.exec(`
        ALTER TABLE breeding_sessions ADD COLUMN world_id INTEGER REFERENCES worlds(id);
        UPDATE breeding_sessions SET world_id=(SELECT pd.world_id FROM player_dragons pd WHERE pd.id=breeding_sessions.parent1_id);
        ALTER TABLE eggs ADD COLUMN world_id INTEGER REFERENCES worlds(id);
        UPDATE eggs SET world_id=(SELECT bs.world_id FROM breeding_sessions bs WHERE bs.id=eggs.breeding_id);
        CREATE INDEX idx_breeding_player_world_status ON breeding_sessions(player_id,world_id,status,id);
        CREATE INDEX idx_eggs_world_status ON eggs(world_id,status,id);

        CREATE TRIGGER breeding_world_scope_insert
        BEFORE INSERT ON breeding_sessions WHEN NEW.world_id IS NOT NULL
        BEGIN
            SELECT CASE WHEN NOT EXISTS (
                SELECT 1 FROM player_dragons p1 JOIN player_dragons p2
                JOIN world_dragon_catalog c1 ON c1.id=p1.world_catalog_id AND c1.world_id=p1.world_id
                JOIN world_dragon_catalog c2 ON c2.id=p2.world_catalog_id AND c2.world_id=p2.world_id
                WHERE p1.id=NEW.parent1_id AND p2.id=NEW.parent2_id
                  AND p1.player_id=NEW.player_id AND p2.player_id=NEW.player_id
                  AND p1.world_id=NEW.world_id AND p2.world_id=NEW.world_id
            ) THEN RAISE(ABORT, 'breeding parents must belong to the same world and catalog') END;
        END;
        CREATE TRIGGER breeding_world_scope_update
        BEFORE UPDATE OF world_id,parent1_id,parent2_id,player_id ON breeding_sessions WHEN NEW.world_id IS NOT NULL
        BEGIN
            SELECT CASE WHEN NOT EXISTS (
                SELECT 1 FROM player_dragons p1 JOIN player_dragons p2
                JOIN world_dragon_catalog c1 ON c1.id=p1.world_catalog_id AND c1.world_id=p1.world_id
                JOIN world_dragon_catalog c2 ON c2.id=p2.world_catalog_id AND c2.world_id=p2.world_id
                WHERE p1.id=NEW.parent1_id AND p2.id=NEW.parent2_id
                  AND p1.player_id=NEW.player_id AND p2.player_id=NEW.player_id
                  AND p1.world_id=NEW.world_id AND p2.world_id=NEW.world_id
            ) THEN RAISE(ABORT, 'breeding parents must belong to the same world and catalog') END;
        END;
        CREATE TRIGGER breeding_default_world
        AFTER INSERT ON breeding_sessions WHEN NEW.world_id IS NULL
        BEGIN
            UPDATE breeding_sessions SET world_id=(SELECT world_id FROM player_dragons WHERE id=NEW.parent1_id)
            WHERE id=NEW.id;
        END;
        CREATE TRIGGER player_dragon_world_breeding_guard
        BEFORE UPDATE OF world_id ON player_dragons WHEN NEW.world_id<>OLD.world_id AND EXISTS (
            SELECT 1 FROM breeding_sessions bs WHERE bs.parent1_id=OLD.id OR bs.parent2_id=OLD.id
        )
        BEGIN SELECT RAISE(ABORT, 'dragon world change would invalidate breeding history'); END;

        CREATE TRIGGER egg_world_scope_insert
        BEFORE INSERT ON eggs
        BEGIN
            SELECT CASE WHEN NOT EXISTS (
                SELECT 1 FROM breeding_sessions bs JOIN world_dragon_catalog c
                  ON c.world_id=bs.world_id AND c.dragon_id=NEW.dragon_id
                WHERE bs.id=NEW.breeding_id AND bs.world_id=NEW.world_id
            ) THEN RAISE(ABORT, 'egg result must exist in breeding world catalog') END;
        END;
        CREATE TRIGGER egg_default_world
        AFTER INSERT ON eggs WHEN NEW.world_id IS NULL
        BEGIN
            UPDATE eggs SET world_id=(SELECT world_id FROM breeding_sessions WHERE id=NEW.breeding_id)
            WHERE id=NEW.id;
        END;
        CREATE TRIGGER egg_world_scope_update
        BEFORE UPDATE OF world_id,breeding_id,dragon_id ON eggs
        BEGIN
            SELECT CASE WHEN NOT EXISTS (
                SELECT 1 FROM breeding_sessions bs JOIN world_dragon_catalog c
                  ON c.world_id=bs.world_id AND c.dragon_id=NEW.dragon_id
                WHERE bs.id=NEW.breeding_id AND bs.world_id=NEW.world_id
            ) THEN RAISE(ABORT, 'egg result must exist in breeding world catalog') END;
        END;
    `);
}

module.exports = { id: 8, name: 'world-scoped-breeding-and-eggs', up };
