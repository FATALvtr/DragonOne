function up(db) {
    db.exec(`
        CREATE TABLE admin_role_assignments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            player_id INTEGER NOT NULL,
            role_key TEXT NOT NULL CHECK(role_key IN ('principal_admin','events_admin','moderator','viewer')),
            assigned_by INTEGER,
            assigned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            revoked_at TEXT,
            FOREIGN KEY(player_id) REFERENCES players(id),
            FOREIGN KEY(assigned_by) REFERENCES players(id)
        );
        CREATE UNIQUE INDEX idx_admin_role_active
            ON admin_role_assignments(player_id, role_key) WHERE revoked_at IS NULL;
        CREATE INDEX idx_admin_role_player_active
            ON admin_role_assignments(player_id) WHERE revoked_at IS NULL;

        CREATE TABLE idempotency_keys (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            player_id INTEGER NOT NULL,
            operation_key TEXT NOT NULL,
            request_hash TEXT NOT NULL,
            response_status INTEGER,
            response_json TEXT,
            state TEXT NOT NULL DEFAULT 'processing' CHECK(state IN ('processing','completed')),
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            completed_at TEXT,
            FOREIGN KEY(player_id) REFERENCES players(id),
            UNIQUE(player_id, operation_key)
        );
        CREATE INDEX idx_idempotency_created ON idempotency_keys(created_at);

        CREATE TABLE audit_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            actor_player_id INTEGER,
            action TEXT NOT NULL,
            entity_type TEXT NOT NULL,
            entity_id TEXT,
            outcome TEXT NOT NULL CHECK(outcome IN ('success','denied','failure')),
            correlation_id TEXT NOT NULL,
            details_json TEXT NOT NULL DEFAULT '{}',
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(actor_player_id) REFERENCES players(id)
        );
        CREATE INDEX idx_audit_events_actor_time ON audit_events(actor_player_id, created_at);
        CREATE INDEX idx_audit_events_entity ON audit_events(entity_type, entity_id, created_at);
        CREATE INDEX idx_audit_events_correlation ON audit_events(correlation_id);

        CREATE TABLE sync_outbox (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            player_id INTEGER NOT NULL,
            operation_key TEXT NOT NULL,
            operation_type TEXT NOT NULL,
            payload_json TEXT NOT NULL,
            state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','accepted','rejected')),
            server_result_json TEXT,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            resolved_at TEXT,
            FOREIGN KEY(player_id) REFERENCES players(id),
            UNIQUE(player_id, operation_key)
        );
        CREATE INDEX idx_sync_outbox_player_state ON sync_outbox(player_id, state, created_at);
    `);
}

module.exports = { id: 2, name: 'phase1-foundations', up };
