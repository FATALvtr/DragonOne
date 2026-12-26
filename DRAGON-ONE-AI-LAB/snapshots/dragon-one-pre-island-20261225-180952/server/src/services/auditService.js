const db = require('../database/database');

function recordAudit({ actorPlayerId = null, action, entityType, entityId = null, outcome, correlationId, details = {} }) {
    db.prepare(`
        INSERT INTO audit_events(
            actor_player_id, action, entity_type, entity_id, outcome,
            correlation_id, details_json
        ) VALUES(?,?,?,?,?,?,?)
    `).run(
        actorPlayerId,
        action,
        entityType,
        entityId === null ? null : String(entityId),
        outcome,
        correlationId,
        JSON.stringify(details)
    );
}

function auditMutation(req, res, next) {
    const sendJson = res.json.bind(res);
    let recorded = false;
    res.json = payload => {
        if (res.getHeader('Idempotency-Replayed') === 'true') return sendJson(payload);
        if (!recorded) {
            recorded = true;
            try {
                const outcome = res.statusCode < 400 ? 'success' :
                    res.statusCode === 401 || res.statusCode === 403 ? 'denied' : 'failure';
                const entityId = req.params.ownershipId ?? req.params.breedingId ?? req.params.eggId ?? req.params.buildingId ?? req.params.islandId ?? null;
                recordAudit({
                    actorPlayerId: req.usuario?.id ?? null,
                    action: `${req.method} ${req.route?.path ?? req.path}`,
                    entityType: req.baseUrl || 'api',
                    entityId,
                    outcome,
                    correlationId: req.correlationId,
                    details: { status: res.statusCode }
                });
            } catch (error) {
                // Do not expose event details or silently claim audit success.
                return next(error);
            }
        }
        return sendJson(payload);
    };
    return next();
}

module.exports = { recordAudit, auditMutation };
