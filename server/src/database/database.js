
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');

// ======================================
// CONFIGURAÇÃO DO BANCO DE DADOS
// ======================================

const dataDir = path.join(__dirname, '../../data');

if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = process.env.DRAGON_ONE_DB_PATH
    ? path.resolve(process.env.DRAGON_ONE_DB_PATH)
    : path.join(dataDir, 'dragon-one.sqlite');

const dbDir = path.dirname(dbPath);

if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
}

const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');

// ======================================
// TABELAS PRINCIPAIS
// ======================================

db.exec(`
    CREATE TABLE IF NOT EXISTS players (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'player'
            CHECK(role IN ('player', 'admin')),
        level INTEGER NOT NULL DEFAULT 1,
        experience INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS dragons (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        element TEXT NOT NULL,
        rarity TEXT NOT NULL,
        description TEXT,
        base_power INTEGER NOT NULL DEFAULT 10
    );

    CREATE TABLE IF NOT EXISTS player_dragons (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        player_id INTEGER NOT NULL,
        dragon_id INTEGER NOT NULL,
        level INTEGER NOT NULL DEFAULT 1,
        experience INTEGER NOT NULL DEFAULT 0,
        obtained_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (player_id) REFERENCES players(id),
        FOREIGN KEY (dragon_id) REFERENCES dragons(id)
    );

    CREATE TABLE IF NOT EXISTS inventory (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        player_id INTEGER NOT NULL,
        item_name TEXT NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (player_id) REFERENCES players(id),
        UNIQUE(player_id, item_name)
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        player_id INTEGER,
        action TEXT NOT NULL,
        details TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (player_id) REFERENCES players(id)
    );

    CREATE TABLE IF NOT EXISTS game_settings (
        setting_key TEXT PRIMARY KEY,
        setting_value TEXT NOT NULL
    );
`);

// ======================================
// SISTEMA DE ILHAS E HABITATS
// ======================================

db.exec(`
    CREATE TABLE IF NOT EXISTS islands (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        player_id INTEGER NOT NULL UNIQUE,
        name TEXT NOT NULL DEFAULT 'Ilha Principal',
        level INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (player_id) REFERENCES players(id)
    );

    CREATE TABLE IF NOT EXISTS habitats (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        island_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        element TEXT NOT NULL,
        capacity INTEGER NOT NULL DEFAULT 2,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (island_id) REFERENCES islands(id),
        UNIQUE(island_id, name)
    );
`);

// Migração: adicionar habitat_id aos dragões existentes
const colunasDragon = db.prepare(
    'PRAGMA table_info(player_dragons)'
).all();

if (!colunasDragon.some(coluna => coluna.name === 'habitat_id')) {
    db.exec(`
        ALTER TABLE player_dragons
        ADD COLUMN habitat_id INTEGER
        REFERENCES habitats(id)
    `);
}

// ======================================
// DRAGÕES INICIAIS
// ======================================

const insertDragon = db.prepare(`
    INSERT OR IGNORE INTO dragons
    (name, element, rarity, description, base_power)
    VALUES (?, ?, ?, ?, ?)
`);

const initialDragons = [
    ['Dragão Flamejante', 'Fogo', 'Comum',
        'Um dragão de elemento fogo.', 15],

    ['Dragão Aquático', 'Água', 'Comum',
        'Um dragão de elemento água.', 12],

    ['Dragão Terrestre', 'Terra', 'Comum',
        'Um dragão de elemento terra.', 14],

    ['Dragão Elétrico', 'Elétrico', 'Raro',
        'Um dragão de elemento elétrico.', 20]
];

for (const dragon of initialDragons) {
    insertDragon.run(...dragon);
}

// ======================================
// SISTEMA DE ELEMENTOS MÚLTIPLOS
// ======================================

db.exec(`
    CREATE TABLE IF NOT EXISTS dragon_elements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        dragon_id INTEGER NOT NULL,
        element TEXT NOT NULL,

        FOREIGN KEY (dragon_id)
            REFERENCES dragons(id)
            ON DELETE CASCADE,

        UNIQUE(dragon_id, element)
    );

    CREATE INDEX IF NOT EXISTS idx_dragon_elements_element
    ON dragon_elements(element);
`);

// Migrar os elementos principais dos dragões existentes
const inserirElemento = db.prepare(`
    INSERT OR IGNORE INTO dragon_elements
    (dragon_id, element)
    VALUES (?, ?)
`);

const dragonsExistentes = db.prepare(`
    SELECT id, element FROM dragons
`).all();

for (const dragon of dragonsExistentes) {
    inserirElemento.run(dragon.id, dragon.element);
}

console.log('Sistema de elementos múltiplos preparado!');

// ======================================
// SISTEMA DE REPRODUÇÃO E INCUBAÇÃO
// ======================================

db.exec(`
    CREATE TABLE IF NOT EXISTS breeding_sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,

        player_id INTEGER NOT NULL,
        parent1_id INTEGER NOT NULL,
        parent2_id INTEGER NOT NULL,

        status TEXT NOT NULL DEFAULT 'breeding'
            CHECK (
                status IN ('breeding', 'completed', 'cancelled')
            ),

        started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        finishes_at TEXT,

        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

        CHECK (parent1_id != parent2_id),

        FOREIGN KEY (player_id)
            REFERENCES players(id),

        FOREIGN KEY (parent1_id)
            REFERENCES player_dragons(id),

        FOREIGN KEY (parent2_id)
            REFERENCES player_dragons(id)
    );

    CREATE TABLE IF NOT EXISTS eggs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,

        breeding_id INTEGER NOT NULL UNIQUE,
        dragon_id INTEGER NOT NULL,

        status TEXT NOT NULL DEFAULT 'incubating'
            CHECK (status IN ('incubating', 'hatched')),

        started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        finishes_at TEXT NOT NULL,
        hatched_at TEXT,

        FOREIGN KEY (breeding_id)
            REFERENCES breeding_sessions(id),

        FOREIGN KEY (dragon_id)
            REFERENCES dragons(id)
    );

        CREATE TABLE IF NOT EXISTS breeding_recipes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,

        parent1_dragon_id INTEGER NOT NULL,
        parent2_dragon_id INTEGER NOT NULL,
        offspring_dragon_id INTEGER NOT NULL,

        chance REAL NOT NULL DEFAULT 100
            CHECK (chance > 0 AND chance <= 100),

        breeding_seconds INTEGER NOT NULL DEFAULT 60
            CHECK (breeding_seconds > 0),

        incubation_seconds INTEGER NOT NULL DEFAULT 300
            CHECK (incubation_seconds > 0),

        FOREIGN KEY (parent1_dragon_id) REFERENCES dragons(id),
        FOREIGN KEY (parent2_dragon_id) REFERENCES dragons(id),
        FOREIGN KEY (offspring_dragon_id) REFERENCES dragons(id),

        CHECK (parent1_dragon_id != parent2_dragon_id),

        UNIQUE(parent1_dragon_id, parent2_dragon_id)
    );

    CREATE INDEX IF NOT EXISTS idx_breeding_recipes_parents
    ON breeding_recipes(parent1_dragon_id, parent2_dragon_id);

    CREATE INDEX IF NOT EXISTS idx_breeding_player
    ON breeding_sessions(player_id);

    CREATE INDEX IF NOT EXISTS idx_eggs_status
    ON eggs(status);
`);

console.log('Sistema de reprodução e incubação preparado!');


// ======================================
// EVOLUÇÃO DO SISTEMA DE RESULTADOS
// ======================================

// Permite vários dragões possíveis para uma mesma receita.
db.exec(`
    CREATE TABLE IF NOT EXISTS breeding_recipe_results (
        id INTEGER PRIMARY KEY AUTOINCREMENT,

        recipe_id INTEGER NOT NULL,
        offspring_dragon_id INTEGER NOT NULL,

        weight REAL NOT NULL DEFAULT 1
            CHECK (weight > 0),

        enabled INTEGER NOT NULL DEFAULT 1
            CHECK (enabled IN (0, 1)),

        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

        FOREIGN KEY (recipe_id)
            REFERENCES breeding_recipes(id)
            ON DELETE CASCADE,

        FOREIGN KEY (offspring_dragon_id)
            REFERENCES dragons(id),

        UNIQUE(recipe_id, offspring_dragon_id)
    );

    CREATE INDEX IF NOT EXISTS idx_breeding_results_recipe
    ON breeding_recipe_results(recipe_id);
`);

// Migração: preservar os resultados das receitas antigas.
db.exec(`
    INSERT OR IGNORE INTO breeding_recipe_results
    (recipe_id, offspring_dragon_id, weight, enabled)
    SELECT
        id,
        offspring_dragon_id,
        chance,
        1
    FROM breeding_recipes;
`);

// Migração: adicionar controle de resultado às sessões.
const colunasBreeding = db.prepare(
    'PRAGMA table_info(breeding_sessions)'
).all();

if (!colunasBreeding.some(coluna =>
    coluna.name === 'selected_offspring_dragon_id'
)) {
    db.exec(`
        ALTER TABLE breeding_sessions
        ADD COLUMN selected_offspring_dragon_id INTEGER
        REFERENCES dragons(id);
    `);
}

if (!colunasBreeding.some(coluna =>
    coluna.name === 'result_mode'
)) {
    db.exec(`
        ALTER TABLE breeding_sessions
        ADD COLUMN result_mode TEXT NOT NULL DEFAULT 'automatic'
        CHECK (result_mode IN ('automatic', 'admin_forced'));
    `);
}

if (!colunasBreeding.some(coluna =>
    coluna.name === 'result_locked_at'
)) {
    db.exec(`
        ALTER TABLE breeding_sessions
        ADD COLUMN result_locked_at TEXT;
    `);
}

console.log('Resultados múltiplos de reprodução preparados!');
console.log('Migração das sessões de reprodução concluída!');


// ======================================
// CONFIGURAÇÕES INICIAIS
// ======================================

db.prepare(`
    INSERT OR IGNORE INTO game_settings
    (setting_key, setting_value)
    VALUES (?, ?)
`).run('game_name', 'Dragon One');

// ======================================
// RECEITAS INICIAIS DE REPRODUÇÃO
// ======================================

const seedBreedingRecipes = require('./seedBreedingRecipes');

const receitasIniciais = seedBreedingRecipes(db);

console.log(
    `Receitas de reprodução verificadas: ` +
    `${receitasIniciais.created} criada(s), ` +
    `${receitasIniciais.existing} já existente(s).`
);

console.log('Banco de dados Dragon One conectado!');
console.log('Tabelas verificadas e dragões iniciais cadastrados.');

module.exports = db;
