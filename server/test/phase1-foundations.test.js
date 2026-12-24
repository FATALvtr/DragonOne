const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dragon-one-phase1-'));
const testDbPath = path.join(tempDir, 'phase1.sqlite');
process.env.DRAGON_ONE_DB_PATH = testDbPath;
process.env.JWT_SECRET = 'phase1-test-secret';

const app = require('../src/app');
const db = require('../src/database/database');
const { hasPermission } = require('../src/security/permissions');
const { positiveSafeInteger } = require('../src/validation/requestValidation');

let server;
let baseUrl;

before(async () => {
    server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
});

async function api(route, { method = 'GET', token, body, key } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (key) headers['Idempotency-Key'] = key;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${baseUrl}${route}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    return { response, payload: await response.json() };
}

describe('fundamentos da FASE 1', () => {
    it('aplica baseline e migration de fundaÃ§Ãµes uma vez em banco novo', () => {
        assert.equal(db.prepare('PRAGMA user_version').get().user_version, 14);
        assert.deepEqual(
            db.prepare('SELECT version FROM schema_migrations ORDER BY version').all().map(row => row.version),
            [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]
        );
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM breeding_recipes').get().n, 6);
        assert.equal(db.prepare("SELECT COUNT(*) AS n FROM world_breeding_recipes WHERE world_id=(SELECT id FROM worlds WHERE world_key='normal')").get().n, 6);
        assert.ok(db.prepare("PRAGMA table_info('player_buildings')").all().some(column => column.name === 'last_production_at'));
        assert.equal(db.prepare('SELECT COUNT(*) n FROM world_evolution_rules').get().n, 0);
    });

    it('aplica a matriz RBAC sem ampliar automaticamente o papel legado admin', () => {
        assert.equal(hasPermission(['principal_admin'], 'events.publish'), true);
        assert.equal(hasPermission(['events_admin'], 'events.publish'), true);
        assert.equal(hasPermission(['events_admin'], 'players.moderate'), false);
        assert.equal(hasPermission(['moderator'], 'players.moderate'), true);
        assert.equal(hasPermission(['viewer'], 'events.publish'), false);
        assert.equal(hasPermission([], 'admin.read'), false);
    });

    it('aplica e revoga papel administrativo imediatamente via ferramenta local auditada', async () => {
        const playerId = Number(db.prepare(`
            INSERT INTO players(username,email,password_hash) VALUES('rolecheck','rolecheck@test.local','test')
        `).run().lastInsertRowid);
        const token = require('jsonwebtoken').sign({ id: playerId, role: 'player' }, process.env.JWT_SECRET);
        assert.equal((await api('/api/admin/permissions', { token })).response.status, 403);
        const script = path.resolve(__dirname, '../scripts/set-admin-role.js');
        const grant = spawnSync(process.execPath, [script, 'grant', String(playerId), 'viewer', '--confirm-role-change'], {
            encoding: 'utf8', env: { ...process.env, DRAGON_ONE_DB_PATH: testDbPath }
        });
        assert.equal(grant.status, 0, grant.stderr);
        assert.deepEqual(db.prepare('SELECT role_key FROM admin_role_assignments WHERE player_id=? AND revoked_at IS NULL').all(playerId).map(row => row.role_key), ['viewer']);
        const authorized = await api('/api/admin/permissions', { token });
        assert.equal(authorized.response.status, 200);
        assert.deepEqual(authorized.payload.roles, ['viewer']);
        const revoke = spawnSync(process.execPath, [script, 'revoke', String(playerId), 'viewer', '--confirm-role-change'], {
            encoding: 'utf8', env: { ...process.env, DRAGON_ONE_DB_PATH: testDbPath }
        });
        assert.equal(revoke.status, 0, revoke.stderr);
        assert.equal(db.prepare('SELECT COUNT(*) n FROM admin_role_assignments WHERE player_id=? AND revoked_at IS NULL').get(playerId).n, 0);
        assert.equal(db.prepare('SELECT role FROM players WHERE id=?').get(playerId).role, 'player');
        assert.equal((await api('/api/admin/permissions', { token })).response.status, 403);
    });

    it('compartilha a validaÃ§Ã£o de IDs e impÃµe invariantes no SQLite', () => {
        assert.equal(positiveSafeInteger(1), true);
        assert.equal(positiveSafeInteger(0), false);
        assert.equal(positiveSafeInteger('1'), false);
        const playerId = Number(db.prepare(`
            INSERT INTO players(username,email,password_hash) VALUES('guardtest','guardtest@test.local','test')
        `).run().lastInsertRowid);
        assert.throws(() => db.prepare(
            'INSERT INTO inventory(player_id,item_name,quantity) VALUES(?,?,?)'
        ).run(playerId, 'invalid', -1), /inventory quantity cannot be negative/);
        const islandId = Number(db.prepare('INSERT INTO islands(player_id) VALUES(?)').run(playerId).lastInsertRowid);
        assert.throws(() => db.prepare(
            'INSERT INTO habitats(island_id,name,element,capacity) VALUES(?,?,?,0)'
        ).run(islandId, 'Invalid', 'Fogo'), /habitat capacity must be positive/);
        const ownership1 = Number(db.prepare('INSERT INTO player_dragons(player_id,dragon_id) VALUES(?,1)').run(playerId).lastInsertRowid);
        const ownership2 = Number(db.prepare('INSERT INTO player_dragons(player_id,dragon_id) VALUES(?,2)').run(playerId).lastInsertRowid);
        assert.throws(() => db.prepare(`
            INSERT INTO breeding_sessions(player_id,parent1_id,parent2_id,status,finishes_at)
            VALUES(?,?,?,'breeding',CURRENT_TIMESTAMP)
        `).run(playerId, ownership1, ownership1 + 999999), /breeding parents must belong to player/);
        db.prepare(`
            INSERT INTO breeding_sessions(player_id,parent1_id,parent2_id,status,finishes_at)
            VALUES(?,?,?,'breeding',CURRENT_TIMESTAMP)
        `).run(playerId, ownership1, ownership2);
        assert.throws(() => db.prepare(`
            INSERT INTO breeding_sessions(player_id,parent1_id,parent2_id,status,finishes_at)
            VALUES(?,?,?,'breeding',CURRENT_TIMESTAMP)
        `).run(playerId, ownership2, ownership1), /breeding parent already active/);
    });

    it('mantÃ©m trilha de auditoria append-only', () => {
        const event = db.prepare('SELECT id FROM audit_events ORDER BY id LIMIT 1').get();
        assert.ok(event);
        assert.throws(() => db.prepare('UPDATE audit_events SET action=? WHERE id=?').run('tamper', event.id), /audit events are append-only/);
        assert.throws(() => db.prepare('DELETE FROM audit_events WHERE id=?').run(event.id), /audit events are append-only/);
    });

    it('repete uma mutaÃ§Ã£o com a mesma chave sem repetir o efeito e audita a resposta', async () => {
        const registration = await api('/api/auth/register', {
            method: 'POST',
            body: { username: 'phaseone', email: 'phaseone@test.local', senha: 'senhaSegura123' }
        });
        assert.equal(registration.response.status, 201);
        const login = await api('/api/auth/login', {
            method: 'POST',
            body: { email: 'phaseone@test.local', senha: 'senhaSegura123' }
        });
        const dragon = db.prepare('SELECT id FROM player_dragons WHERE player_id=?').get(login.payload.jogador.id);
        const route = `/api/players/my-dragons/${dragon.id}/train`;
        const first = await api(route, { method: 'POST', token: login.payload.token, key: 'phase1-train-001' });
        const repeated = await api(route, { method: 'POST', token: login.payload.token, key: 'phase1-train-001' });

        assert.equal(first.response.status, 200);
        assert.equal(repeated.response.status, 200);
        assert.equal(repeated.response.headers.get('idempotency-replayed'), 'true');
        assert.deepEqual(repeated.payload, first.payload);
        assert.equal(db.prepare('SELECT experience FROM player_dragons WHERE id=?').get(dragon.id).experience, 10);
        assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_events WHERE action='POST /my-dragons/:ownershipId/train'").get().n, 1);
        assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sync_outbox WHERE operation_key='phase1-train-001' AND state='accepted'").get().n, 1);
    });

    it('exige chave em toda mutaÃ§Ã£o autenticada protegida', async () => {
        const login = await api('/api/auth/login', {
            method: 'POST', body: { email: 'phaseone@test.local', senha: 'senhaSegura123' }
        });
        const dragon = db.prepare('SELECT id FROM player_dragons WHERE player_id=?').get(login.payload.jogador.id);
        const response = await api(`/api/players/my-dragons/${dragon.id}/train`, {
            method: 'POST', token: login.payload.token
        });
        assert.equal(response.response.status, 428);
        assert.equal(response.payload.code, 'IDEMPOTENCY_KEY_REQUIRED');
    });

    it('rejeita reutilizaÃ§Ã£o de chave com requisiÃ§Ã£o diferente', async () => {
        const player = db.prepare("SELECT id FROM players WHERE email='phaseone@test.local'").get();
        const login = await api('/api/auth/login', {
            method: 'POST', body: { email: 'phaseone@test.local', senha: 'senhaSegura123' }
        });
        db.prepare('INSERT INTO player_dragons(player_id, dragon_id) VALUES(?, 2)').run(player.id);
        const dragons = db.prepare('SELECT id FROM player_dragons WHERE player_id=? ORDER BY id').all(player.id);
        const result = await api(`/api/players/my-dragons/${dragons[0].id}/habitat`, {
            method: 'PATCH', token: login.payload.token, key: 'phase1-shared-key', body: { habitatId: null }
        });
        assert.equal(result.response.status, 200);
        const conflict = await api(`/api/players/my-dragons/${dragons[1].id}/habitat`, {
            method: 'PATCH', token: login.payload.token, key: 'phase1-shared-key', body: { habitatId: null }
        });
        assert.equal(conflict.response.status, 409);
    });

    it('adota uma cÃ³pia do banco legado sem reaplicar baseline nem alterar a origem', () => {
        const candidate = path.join(tempDir, 'legacy-copy.sqlite');
        const legacy = new DatabaseSync(candidate);
        legacy.exec('PRAGMA foreign_keys=ON');
        legacy.exec('BEGIN IMMEDIATE');
        require('../src/database/migrations/001_legacy_schema').up(legacy);
        legacy.exec('COMMIT');
        require('../src/database/seedBreedingRecipes')(legacy);
        legacy.close();
        const beforeHash = require('node:crypto').createHash('sha256').update(fs.readFileSync(candidate)).digest('hex');
        const adoptedPath = path.join(tempDir, 'adopted.sqlite');
        fs.copyFileSync(candidate, adoptedPath);
        const child = spawnSync(process.execPath, ['-e', `const db=require(${JSON.stringify(path.resolve(__dirname, '../src/database/database'))}); console.log(JSON.stringify({version:db.prepare('PRAGMA user_version').get().user_version,players:db.prepare('SELECT COUNT(*) n FROM players').get().n})); db.close();`], {
            encoding: 'utf8',
            env: { ...process.env, DRAGON_ONE_DB_PATH: adoptedPath }
        });
        assert.equal(child.status, 0, child.stderr);
        const result = JSON.parse(child.stdout.trim());
        assert.equal(result.version, 14);
        const check = new DatabaseSync(adoptedPath, { readOnly: true });
        assert.deepEqual(check.prepare('SELECT version FROM schema_migrations ORDER BY version').all().map(row => row.version), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
        check.close();
        const sourceHashAfter = require('node:crypto').createHash('sha256').update(fs.readFileSync(candidate)).digest('hex');
        assert.equal(sourceHashAfter, beforeHash);
    });

    it('cria e restaura backup somente em destino novo, verificando o resultado', () => {
        const backupPath = path.join(tempDir, 'validated-backup.sqlite');
        const restorePath = path.join(tempDir, 'restored-copy.sqlite');
        const backup = spawnSync(process.execPath, [
            path.resolve(__dirname, '../scripts/backup-db.js'), backupPath
        ], { encoding: 'utf8', env: { ...process.env, DRAGON_ONE_DB_PATH: testDbPath } });
        assert.equal(backup.status, 0, backup.stderr);
        const restore = spawnSync(process.execPath, [
            path.resolve(__dirname, '../scripts/restore-db-copy.js'), backupPath, restorePath
        ], { encoding: 'utf8' });
        assert.equal(restore.status, 0, restore.stderr);
        const restored = new DatabaseSync(restorePath, { readOnly: true });
        assert.equal(restored.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
        assert.deepEqual(restored.prepare('PRAGMA foreign_key_check').all(), []);
        assert.equal(restored.prepare('PRAGMA user_version').get().user_version, 14);
        restored.close();
    });
});


