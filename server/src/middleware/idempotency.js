const crypto = require('node:crypto');
const db = require('../database/database');

function canonical(value) {
    if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
    if (value && typeof value === 'object') {
        return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
    }
    return JSON.stringify(value ?? null);
}

function fingerprint(req) {
    return crypto.createHash('sha256')
        .update(`${req.method}\n${req.originalUrl}\n${canonical(req.body)}`)
        .digest('hex');
}

function idempotency(req, res, next) {
    const key = req.get('Idempotency-Key');
    if (!key) {
        return res.status(428).json({
            code: 'IDEMPOTENCY_KEY_REQUIRED',
            mensagem: 'Esta operação exige uma chave Idempotency-Key.'
        });
    }
    if (!req.usuario) return res.status(401).json({ mensagem: 'Autenticação necessária.' });
    if (key.length < 8 || key.length > 128 || !/^[A-Za-z0-9._:-]+$/.test(key)) {
        return res.status(400).json({ mensagem: 'Chave de idempotência inválida.' });
    }

    const hash = fingerprint(req);
    try {
        const inserted = db.prepare(`
            INSERT INTO idempotency_keys(player_id, operation_key, request_hash)
            VALUES(?,?,?) ON CONFLICT(player_id, operation_key) DO NOTHING
        `).run(req.usuario.id, key, hash);
        const record = db.prepare(`
            SELECT request_hash, response_status, response_json, state
            FROM idempotency_keys WHERE player_id = ? AND operation_key = ?
        `).get(req.usuario.id, key);

        if (!record || record.request_hash !== hash) {
            return res.status(409).json({ mensagem: 'A chave já foi usada com outra requisição.' });
        }
        if (inserted.changes === 0) {
            if (record.state === 'completed') {
                res.set('Idempotency-Replayed', 'true');
                return res.status(record.response_status).json(JSON.parse(record.response_json));
            }
            return res.status(409).json({
                code: 'IDEMPOTENCY_IN_PROGRESS',
                mensagem: 'A operação está em processamento ou precisa de reconciliação.'
            });
        }

        const sendJson = res.json.bind(res);
        res.json = payload => {
            const responseJson = JSON.stringify(payload ?? null);
            db.exec('BEGIN IMMEDIATE');
            try {
                db.prepare(`
                    UPDATE idempotency_keys SET state='completed', response_status=?,
                        response_json=?, completed_at=CURRENT_TIMESTAMP
                    WHERE player_id=? AND operation_key=? AND request_hash=? AND state='processing'
                `).run(res.statusCode, responseJson, req.usuario.id, key, hash);
                db.prepare(`
                    INSERT INTO sync_outbox(player_id, operation_key, operation_type, payload_json, state, server_result_json, resolved_at)
                    VALUES(?,?,?,?,?,?,CURRENT_TIMESTAMP)
                    ON CONFLICT(player_id, operation_key) DO NOTHING
                `).run(
                    req.usuario.id,
                    key,
                    `${req.method} ${req.route?.path ?? req.path}`,
                    JSON.stringify(req.body ?? null),
                    res.statusCode < 400 ? 'accepted' : 'rejected',
                    responseJson
                );
                db.exec('COMMIT');
            } catch (error) {
                db.exec('ROLLBACK');
                throw error;
            }
            return sendJson(payload);
        };
        return next();
    } catch (error) {
        return next(error);
    }
}

module.exports = idempotency;
module.exports.canonical = canonical;
module.exports.fingerprint = fingerprint;
