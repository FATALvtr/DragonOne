function up(db) {
    db.exec(`
        CREATE TABLE players (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE,
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'player' CHECK(role IN ('player', 'admin')),
            level INTEGER NOT NULL DEFAULT 1,
            experience INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE dragons (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL UNIQUE,
            element TEXT NOT NULL,
            rarity TEXT NOT NULL,
            description TEXT,
            base_power INTEGER NOT NULL DEFAULT 10
        );
        CREATE TABLE player_dragons (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            player_id INTEGER NOT NULL,
            dragon_id INTEGER NOT NULL,
            level INTEGER NOT NULL DEFAULT 1,
            experience INTEGER NOT NULL DEFAULT 0,
            obtained_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            habitat_id INTEGER REFERENCES habitats(id),
            FOREIGN KEY(player_id) REFERENCES players(id),
            FOREIGN KEY(dragon_id) REFERENCES dragons(id)
        );
        CREATE TABLE inventory (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            player_id INTEGER NOT NULL,
            item_name TEXT NOT NULL,
            quantity INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY(player_id) REFERENCES players(id),
            UNIQUE(player_id, item_name)
        );
        CREATE TABLE audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            player_id INTEGER,
            action TEXT NOT NULL,
            details TEXT,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(player_id) REFERENCES players(id)
        );
        CREATE TABLE game_settings (setting_key TEXT PRIMARY KEY, setting_value TEXT NOT NULL);
        CREATE TABLE islands (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            player_id INTEGER NOT NULL UNIQUE,
            name TEXT NOT NULL DEFAULT 'Ilha Principal',
            level INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(player_id) REFERENCES players(id)
        );
        CREATE TABLE habitats (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            island_id INTEGER NOT NULL,
            name TEXT NOT NULL,
            element TEXT NOT NULL,
            capacity INTEGER NOT NULL DEFAULT 2,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(island_id) REFERENCES islands(id),
            UNIQUE(island_id, name)
        );
        CREATE TABLE dragon_elements (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            dragon_id INTEGER NOT NULL,
            element TEXT NOT NULL,
            FOREIGN KEY(dragon_id) REFERENCES dragons(id) ON DELETE CASCADE,
            UNIQUE(dragon_id, element)
        );
        CREATE INDEX idx_dragon_elements_element ON dragon_elements(element);
        CREATE TABLE breeding_sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            player_id INTEGER NOT NULL,
            parent1_id INTEGER NOT NULL,
            parent2_id INTEGER NOT NULL,
            status TEXT NOT NULL DEFAULT 'breeding' CHECK(status IN ('breeding','completed','cancelled')),
            started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            finishes_at TEXT,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            selected_offspring_dragon_id INTEGER REFERENCES dragons(id),
            result_mode TEXT NOT NULL DEFAULT 'automatic' CHECK(result_mode IN ('automatic','admin_forced')),
            result_locked_at TEXT,
            CHECK(parent1_id != parent2_id),
            FOREIGN KEY(player_id) REFERENCES players(id),
            FOREIGN KEY(parent1_id) REFERENCES player_dragons(id),
            FOREIGN KEY(parent2_id) REFERENCES player_dragons(id)
        );
        CREATE TABLE eggs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            breeding_id INTEGER NOT NULL UNIQUE,
            dragon_id INTEGER NOT NULL,
            status TEXT NOT NULL DEFAULT 'incubating' CHECK(status IN ('incubating','hatched')),
            started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            finishes_at TEXT NOT NULL,
            hatched_at TEXT,
            FOREIGN KEY(breeding_id) REFERENCES breeding_sessions(id),
            FOREIGN KEY(dragon_id) REFERENCES dragons(id)
        );
        CREATE TABLE breeding_recipes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            parent1_dragon_id INTEGER NOT NULL,
            parent2_dragon_id INTEGER NOT NULL,
            offspring_dragon_id INTEGER NOT NULL,
            chance REAL NOT NULL DEFAULT 100 CHECK(chance > 0 AND chance <= 100),
            breeding_seconds INTEGER NOT NULL DEFAULT 60 CHECK(breeding_seconds > 0),
            incubation_seconds INTEGER NOT NULL DEFAULT 300 CHECK(incubation_seconds > 0),
            FOREIGN KEY(parent1_dragon_id) REFERENCES dragons(id),
            FOREIGN KEY(parent2_dragon_id) REFERENCES dragons(id),
            FOREIGN KEY(offspring_dragon_id) REFERENCES dragons(id),
            CHECK(parent1_dragon_id != parent2_dragon_id),
            UNIQUE(parent1_dragon_id, parent2_dragon_id)
        );
        CREATE INDEX idx_breeding_recipes_parents ON breeding_recipes(parent1_dragon_id, parent2_dragon_id);
        CREATE INDEX idx_breeding_player ON breeding_sessions(player_id);
        CREATE INDEX idx_eggs_status ON eggs(status);
        CREATE TABLE breeding_recipe_results (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            recipe_id INTEGER NOT NULL,
            offspring_dragon_id INTEGER NOT NULL,
            weight REAL NOT NULL DEFAULT 1 CHECK(weight > 0),
            enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(recipe_id) REFERENCES breeding_recipes(id) ON DELETE CASCADE,
            FOREIGN KEY(offspring_dragon_id) REFERENCES dragons(id),
            UNIQUE(recipe_id, offspring_dragon_id)
        );
        CREATE INDEX idx_breeding_results_recipe ON breeding_recipe_results(recipe_id);
        INSERT INTO dragons(name, element, rarity, description, base_power) VALUES
            ('Dragão Flamejante','Fogo','Comum','Um dragão de elemento fogo.',15),
            ('Dragão Aquático','Água','Comum','Um dragão de elemento água.',12),
            ('Dragão Terrestre','Terra','Comum','Um dragão de elemento terra.',14),
            ('Dragão Elétrico','Elétrico','Raro','Um dragão de elemento elétrico.',20);
        INSERT INTO dragon_elements(dragon_id, element) SELECT id, element FROM dragons;
        INSERT INTO game_settings(setting_key, setting_value) VALUES ('game_name','Dragon One');
    `);
}

module.exports = { id: 1, name: 'legacy-schema-baseline', up };
