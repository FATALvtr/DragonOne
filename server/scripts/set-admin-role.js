const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');

const [operation, playerIdText, roleKey, confirmation] = process.argv.slice(2);
const allowed = ['principal_admin', 'events_admin', 'moderator', 'viewer'];
if (!['grant', 'revoke'].includes(operation) || !playerIdText || !allowed.includes(roleKey) || confirmation !== '--confirm-role-change') {
    throw new Error(`Uso: node scripts/set-admin-role.js <grant|revoke> <playerId> <${allowed.join('|')}> --confirm-role-change`);
}
const playerId = Number(playerIdText);
if (!Number.isSafeInteger(playerId) || playerId <= 0) throw new Error('playerId inválido.');
const dbPath = process.env.DRAGON_ONE_DB_PATH
    ? path.resolve(process.env.DRAGON_ONE_DB_PATH)
    : path.resolve(__dirname, '../data/dragon-one.sqlite');
const db = new DatabaseSync(dbPath);
db.exec('PRAGMA foreign_keys = ON');
const player = db.prepare('SELECT id FROM players WHERE id=?').get(playerId);
if (!player) throw new Error('Jogador não encontrado.');

db.exec('BEGIN IMMEDIATE');
try {
    if (operation === 'grant') {
        db.prepare(`UPDATE players SET role='admin' WHERE id=?`).run(playerId);
        db.prepare(`
            INSERT INTO admin_role_assignments(player_id, role_key)
            VALUES(?,?) ON CONFLICT(player_id, role_key) WHERE revoked_at IS NULL DO NOTHING
        `).run(playerId, roleKey);
    } else {
        db.prepare(`
            UPDATE admin_role_assignments SET revoked_at=CURRENT_TIMESTAMP
            WHERE player_id=? AND role_key=? AND revoked_at IS NULL
        `).run(playerId, roleKey);
        const remaining = db.prepare(`
            SELECT COUNT(*) n FROM admin_role_assignments
            WHERE player_id=? AND revoked_at IS NULL
        `).get(playerId).n;
        if (remaining === 0) db.prepare(`UPDATE players SET role='player' WHERE id=?`).run(playerId);
    }
    db.prepare(`
        INSERT INTO audit_events(actor_player_id, action, entity_type, entity_id, outcome, correlation_id, details_json)
        VALUES(NULL, 'security.role_assignment', 'player', ?, 'success', ?, ?)
    `).run(String(playerId), `bootstrap-${Date.now()}`, JSON.stringify({ operation, role: roleKey }));
    db.exec('COMMIT');
} catch (error) {
    db.exec('ROLLBACK');
    db.close();
    throw error;
}
db.close();
console.log(JSON.stringify({ playerId, role: roleKey, status: operation === 'grant' ? 'assigned' : 'revoked' }));
