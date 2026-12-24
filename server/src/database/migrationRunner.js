const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const migrations = require('./migrations');

function checksum(filePath) {
    return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function hasLegacySchema(db) {
    const required = [
        'players', 'dragons', 'player_dragons', 'inventory', 'audit_logs',
        'game_settings', 'islands', 'habitats', 'dragon_elements',
        'breeding_sessions', 'eggs', 'breeding_recipes', 'breeding_recipe_results'
    ];
    const existing = new Set(db.prepare(`
        SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'
    `).all().map(row => row.name));
    return required.every(name => existing.has(name));
}

function applyMigrations(db, { legacyFingerprint }) {
    db.exec(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
            version INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            checksum TEXT NOT NULL,
            legacy_fingerprint TEXT,
            applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    `);

    const applied = db.prepare(
        'SELECT version, name, checksum FROM schema_migrations ORDER BY version'
    ).all();
    const appliedByVersion = new Map(applied.map(row => [row.version, row]));

    for (const migration of migrations) {
        const filePath = path.join(__dirname, 'migrations', migration.file);
        const currentChecksum = checksum(filePath);
        const previous = appliedByVersion.get(migration.id);

        if (previous) {
            if (previous.name !== migration.name || previous.checksum !== currentChecksum) {
                throw new Error(`Checksum/nome da migration ${migration.id} divergiu; inicialização bloqueada.`);
            }
            continue;
        }

        if (migration.id === 1 && hasLegacySchema(db)) {
            db.exec('BEGIN IMMEDIATE');
            try {
                db.prepare(`
                    INSERT INTO schema_migrations(version,name,checksum,legacy_fingerprint)
                    VALUES(?,?,?,?)
                `).run(migration.id, migration.name, currentChecksum, legacyFingerprint);
                db.exec(`PRAGMA user_version = ${migration.id}`);
                db.exec('COMMIT');
            } catch (error) {
                db.exec('ROLLBACK');
                throw error;
            }
            continue;
        }

        db.exec('BEGIN IMMEDIATE');
        try {
            migration.up(db);
            db.prepare(`
                INSERT INTO schema_migrations(version,name,checksum)
                VALUES(?,?,?)
            `).run(migration.id, migration.name, currentChecksum);
            db.exec(`PRAGMA user_version = ${migration.id}`);
            db.exec('COMMIT');
        } catch (error) {
            db.exec('ROLLBACK');
            throw error;
        }
    }

    const latest = migrations.at(-1)?.id ?? 0;
    const actual = db.prepare('PRAGMA user_version').get().user_version;
    if (actual !== latest) {
        throw new Error(`user_version inesperada (${actual}); esperado ${latest}.`);
    }
}

module.exports = { applyMigrations, hasLegacySchema };
