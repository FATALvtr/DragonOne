const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { applyMigrations } = require('./migrationRunner');
const seedBreedingRecipes = require('./seedBreedingRecipes');

const defaultPath = path.join(__dirname, '../../data/dragon-one.sqlite');
const dbPath = process.env.DRAGON_ONE_DB_PATH
    ? path.resolve(process.env.DRAGON_ONE_DB_PATH)
    : defaultPath;

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new DatabaseSync(dbPath);
db.exec('PRAGMA foreign_keys = ON');
db.exec('PRAGMA busy_timeout = 5000');

const knownTables = db.prepare(`
    SELECT name FROM sqlite_master
    WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
`).all().map(row => row.name);

const isNewDatabase = knownTables.length === 0;
if (!isNewDatabase) {
    const requiredLegacyTables = [
        'players', 'dragons', 'player_dragons', 'inventory', 'audit_logs',
        'game_settings', 'islands', 'habitats', 'dragon_elements',
        'breeding_sessions', 'eggs', 'breeding_recipes',
        'breeding_recipe_results'
    ];
    const missing = requiredLegacyTables.filter(table => !knownTables.includes(table));
    if (missing.length) {
        db.close();
        throw new Error(`Schema SQLite não reconhecido; tabelas ausentes: ${missing.join(', ')}`);
    }
}

const legacyFingerprint = crypto.createHash('sha256').update(
    isNewDatabase ? 'new-database' : requiredSchemaSnapshot(db)
).digest('hex');
applyMigrations(db, { legacyFingerprint });
const baselineRecord = db.prepare(
    'SELECT legacy_fingerprint FROM schema_migrations WHERE version = 1'
).get();
if (baselineRecord && baselineRecord.legacy_fingerprint === null) {
    seedBreedingRecipes(db);
}

function requiredSchemaSnapshot(database) {
    const requiredColumns = {
        players: ['id', 'username', 'email', 'password_hash', 'role', 'level', 'experience', 'created_at'],
        dragons: ['id', 'name', 'element', 'rarity', 'description', 'base_power'],
        player_dragons: ['id', 'player_id', 'dragon_id', 'level', 'experience', 'obtained_at', 'habitat_id'],
        inventory: ['id', 'player_id', 'item_name', 'quantity'],
        audit_logs: ['id', 'player_id', 'action', 'details', 'created_at'],
        game_settings: ['setting_key', 'setting_value'],
        islands: ['id', 'player_id', 'name', 'level', 'created_at'],
        habitats: ['id', 'island_id', 'name', 'element', 'capacity', 'created_at'],
        dragon_elements: ['id', 'dragon_id', 'element'],
        breeding_sessions: ['id', 'player_id', 'parent1_id', 'parent2_id', 'status', 'started_at', 'finishes_at', 'created_at', 'selected_offspring_dragon_id', 'result_mode', 'result_locked_at'],
        eggs: ['id', 'breeding_id', 'dragon_id', 'status', 'started_at', 'finishes_at', 'hatched_at'],
        breeding_recipes: ['id', 'parent1_dragon_id', 'parent2_dragon_id', 'offspring_dragon_id', 'chance', 'breeding_seconds', 'incubation_seconds'],
        breeding_recipe_results: ['id', 'recipe_id', 'offspring_dragon_id', 'weight', 'enabled', 'created_at']
    };
    const schema = database.prepare(`
        SELECT type, name, tbl_name, sql FROM sqlite_master
        WHERE name NOT LIKE 'sqlite_%'
        ORDER BY type, name
    `).all();
    const namesPresent = new Set(schema.map(item => item.name));
    const missing = Object.entries(requiredColumns).flatMap(([table, columns]) => {
        if (!namesPresent.has(table)) return [`${table} (tabela)`];
        const available = new Set(database.prepare(`PRAGMA table_info(${table})`).all().map(item => item.name));
        return columns.filter(column => !available.has(column)).map(column => `${table}.${column}`);
    });
    if (missing.length) {
        throw new Error(`Schema legado incompleto (${missing.join(', ')}); aplicação interrompida para evitar adoção incorreta.`);
    }
    const foreignKeyViolations = database.prepare('PRAGMA foreign_key_check').all();
    if (foreignKeyViolations.length) {
        throw new Error('Schema legado contém violações de chave estrangeira; adoção interrompida.');
    }
    return schema.map(item => `${item.type}|${item.name}|${item.tbl_name}|${item.sql || ''}`).join('\n');
}

module.exports = db;
