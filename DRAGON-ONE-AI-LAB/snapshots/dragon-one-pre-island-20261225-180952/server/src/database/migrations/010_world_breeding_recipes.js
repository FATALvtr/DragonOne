function up(db) {
    db.exec(`
        CREATE TABLE world_breeding_recipes (
            id INTEGER PRIMARY KEY,
            world_id INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
            recipe_key TEXT NOT NULL,
            parent1_dragon_id INTEGER NOT NULL REFERENCES dragons(id),
            parent2_dragon_id INTEGER NOT NULL REFERENCES dragons(id),
            breeding_seconds INTEGER NOT NULL CHECK(breeding_seconds>0),
            incubation_seconds INTEGER NOT NULL CHECK(incubation_seconds>0),
            enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CHECK(parent1_dragon_id<>parent2_dragon_id),
            UNIQUE(world_id,recipe_key)
        );
        CREATE INDEX idx_world_breeding_recipe_parents
            ON world_breeding_recipes(world_id,parent1_dragon_id,parent2_dragon_id,enabled);

        CREATE TABLE world_breeding_recipe_results (
            id INTEGER PRIMARY KEY,
            recipe_id INTEGER NOT NULL REFERENCES world_breeding_recipes(id) ON DELETE CASCADE,
            offspring_dragon_id INTEGER NOT NULL REFERENCES dragons(id),
            weight REAL NOT NULL CHECK(weight>0),
            enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(recipe_id,offspring_dragon_id)
        );
        CREATE INDEX idx_world_breeding_results_recipe
            ON world_breeding_recipe_results(recipe_id,enabled,offspring_dragon_id);

        INSERT INTO world_breeding_recipes(world_id,recipe_key,parent1_dragon_id,parent2_dragon_id,
            breeding_seconds,incubation_seconds,enabled)
        SELECT w.id,'legacy-' || br.id,br.parent1_dragon_id,br.parent2_dragon_id,
            br.breeding_seconds,br.incubation_seconds,1
        FROM breeding_recipes br JOIN worlds w ON w.world_key='normal'
        JOIN world_dragon_catalog c1 ON c1.world_id=w.id AND c1.dragon_id=br.parent1_dragon_id
        JOIN world_dragon_catalog c2 ON c2.world_id=w.id AND c2.dragon_id=br.parent2_dragon_id;

        INSERT INTO world_breeding_recipe_results(recipe_id,offspring_dragon_id,weight,enabled)
        SELECT wr.id,brr.offspring_dragon_id,brr.weight,brr.enabled
        FROM breeding_recipe_results brr
        JOIN world_breeding_recipes wr ON wr.recipe_key='legacy-' || brr.recipe_id
        JOIN world_dragon_catalog c ON c.world_id=wr.world_id AND c.dragon_id=brr.offspring_dragon_id;

        INSERT INTO world_breeding_recipe_results(recipe_id,offspring_dragon_id,weight,enabled)
        SELECT wr.id,br.offspring_dragon_id,1,1
        FROM breeding_recipes br
        JOIN world_breeding_recipes wr ON wr.recipe_key='legacy-' || br.id
        JOIN world_dragon_catalog c ON c.world_id=wr.world_id AND c.dragon_id=br.offspring_dragon_id
        WHERE NOT EXISTS (SELECT 1 FROM breeding_recipe_results brr WHERE brr.recipe_id=br.id);

        ALTER TABLE breeding_sessions ADD COLUMN world_breeding_recipe_id INTEGER REFERENCES world_breeding_recipes(id);
        ALTER TABLE breeding_sessions ADD COLUMN recipe_snapshot_json TEXT CHECK(recipe_snapshot_json IS NULL OR json_valid(recipe_snapshot_json));
        UPDATE breeding_sessions AS bs SET world_breeding_recipe_id=(
            SELECT wr.id FROM world_breeding_recipes wr
            JOIN player_dragons p1 ON p1.id=bs.parent1_id
            JOIN player_dragons p2 ON p2.id=bs.parent2_id
            WHERE wr.world_id=bs.world_id AND (
                (wr.parent1_dragon_id=p1.dragon_id AND wr.parent2_dragon_id=p2.dragon_id) OR
                (wr.parent1_dragon_id=p2.dragon_id AND wr.parent2_dragon_id=p1.dragon_id)
            ) ORDER BY wr.id LIMIT 1
        );
        UPDATE breeding_sessions AS bs SET recipe_snapshot_json=(
            SELECT json_object('breedingSeconds',wr.breeding_seconds,'incubationSeconds',wr.incubation_seconds,
                'results',json(COALESCE((SELECT json_group_array(json_object('dragonId',r.offspring_dragon_id,'weight',r.weight))
                    FROM world_breeding_recipe_results r WHERE r.recipe_id=wr.id AND r.enabled=1), '[]')))
            FROM world_breeding_recipes wr WHERE wr.id=bs.world_breeding_recipe_id
        ) WHERE bs.world_breeding_recipe_id IS NOT NULL;

        CREATE TRIGGER world_breeding_recipe_parent_insert
        BEFORE INSERT ON world_breeding_recipes
        BEGIN
            SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM world_dragon_catalog c
                WHERE c.world_id=NEW.world_id AND c.dragon_id=NEW.parent1_dragon_id)
              OR NOT EXISTS (SELECT 1 FROM world_dragon_catalog c
                WHERE c.world_id=NEW.world_id AND c.dragon_id=NEW.parent2_dragon_id)
            THEN RAISE(ABORT, 'breeding recipe parents must exist in world catalog') END;
        END;
        CREATE TRIGGER world_breeding_recipe_parent_update
        BEFORE UPDATE OF world_id,parent1_dragon_id,parent2_dragon_id ON world_breeding_recipes
        BEGIN
            SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM world_dragon_catalog c
                WHERE c.world_id=NEW.world_id AND c.dragon_id=NEW.parent1_dragon_id)
              OR NOT EXISTS (SELECT 1 FROM world_dragon_catalog c
                WHERE c.world_id=NEW.world_id AND c.dragon_id=NEW.parent2_dragon_id)
            THEN RAISE(ABORT, 'breeding recipe parents must exist in world catalog') END;
        END;
        CREATE TRIGGER world_breeding_result_catalog_insert
        BEFORE INSERT ON world_breeding_recipe_results
        BEGIN
            SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM world_breeding_recipes r
                JOIN world_dragon_catalog c ON c.world_id=r.world_id AND c.dragon_id=NEW.offspring_dragon_id
                WHERE r.id=NEW.recipe_id)
            THEN RAISE(ABORT, 'breeding result must exist in recipe world catalog') END;
        END;
        CREATE TRIGGER world_breeding_result_catalog_update
        BEFORE UPDATE OF recipe_id,offspring_dragon_id ON world_breeding_recipe_results
        BEGIN
            SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM world_breeding_recipes r
                JOIN world_dragon_catalog c ON c.world_id=r.world_id AND c.dragon_id=NEW.offspring_dragon_id
                WHERE r.id=NEW.recipe_id)
            THEN RAISE(ABORT, 'breeding result must exist in recipe world catalog') END;
        END;
        CREATE TRIGGER breeding_session_recipe_scope_insert
        BEFORE INSERT ON breeding_sessions WHEN NEW.world_breeding_recipe_id IS NOT NULL
        BEGIN
            SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM world_breeding_recipes r
                JOIN player_dragons p1 ON p1.id=NEW.parent1_id
                JOIN player_dragons p2 ON p2.id=NEW.parent2_id
                WHERE r.id=NEW.world_breeding_recipe_id AND r.world_id=NEW.world_id
                  AND p1.world_id=NEW.world_id AND p2.world_id=NEW.world_id
                  AND ((r.parent1_dragon_id=p1.dragon_id AND r.parent2_dragon_id=p2.dragon_id)
                    OR (r.parent1_dragon_id=p2.dragon_id AND r.parent2_dragon_id=p1.dragon_id)))
            THEN RAISE(ABORT, 'breeding session recipe does not match world parents') END;
        END;
        CREATE TRIGGER breeding_session_recipe_scope_update
        BEFORE UPDATE OF world_breeding_recipe_id,world_id,parent1_id,parent2_id ON breeding_sessions
        WHEN NEW.world_breeding_recipe_id IS NOT NULL
        BEGIN
            SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM world_breeding_recipes r
                JOIN player_dragons p1 ON p1.id=NEW.parent1_id
                JOIN player_dragons p2 ON p2.id=NEW.parent2_id
                WHERE r.id=NEW.world_breeding_recipe_id AND r.world_id=NEW.world_id
                  AND p1.world_id=NEW.world_id AND p2.world_id=NEW.world_id
                  AND ((r.parent1_dragon_id=p1.dragon_id AND r.parent2_dragon_id=p2.dragon_id)
                    OR (r.parent1_dragon_id=p2.dragon_id AND r.parent2_dragon_id=p1.dragon_id)))
            THEN RAISE(ABORT, 'breeding session recipe does not match world parents') END;
        END;
    `);
    const missingSessions = db.prepare(`SELECT COUNT(*) n FROM breeding_sessions
        WHERE world_breeding_recipe_id IS NULL OR recipe_snapshot_json IS NULL`).get().n;
    if (missingSessions) throw new Error(`Cannot snapshot ${missingSessions} existing breeding session(s) without a world recipe.`);
}

module.exports = { id: 10, name: 'world-configured-breeding-recipes', up };
