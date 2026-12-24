function up(db) {
    db.exec(`
        CREATE TABLE world_inventory (
            id INTEGER PRIMARY KEY,
            player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
            world_id INTEGER NOT NULL REFERENCES worlds(id),
            item_name TEXT NOT NULL,
            quantity INTEGER NOT NULL CHECK(quantity>=0),
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(player_id,world_id,item_name)
        );

        INSERT INTO world_inventory(player_id,world_id,item_name,quantity)
        SELECT i.player_id,w.id,i.item_name,i.quantity
        FROM inventory i JOIN worlds w ON w.world_key='normal';

        CREATE TABLE world_inventory_ledger (
            id INTEGER PRIMARY KEY,
            player_id INTEGER NOT NULL,
            world_id INTEGER NOT NULL,
            item_name TEXT NOT NULL,
            delta INTEGER NOT NULL CHECK(delta<>0),
            balance_after INTEGER NOT NULL CHECK(balance_after>=0),
            source_type TEXT NOT NULL,
            source_id TEXT,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(player_id,world_id,item_name)
                REFERENCES world_inventory(player_id,world_id,item_name)
        );
        CREATE INDEX idx_world_inventory_ledger_scope
            ON world_inventory_ledger(player_id,world_id,item_name,id);

        CREATE TRIGGER world_inventory_mirror_normal_insert
        AFTER INSERT ON world_inventory
        WHEN (SELECT world_key FROM worlds WHERE id=NEW.world_id)='normal'
        BEGIN
            INSERT INTO inventory(player_id,item_name,quantity) VALUES(NEW.player_id,NEW.item_name,NEW.quantity)
            ON CONFLICT(player_id,item_name) DO UPDATE SET quantity=excluded.quantity;
        END;
        CREATE TRIGGER world_inventory_mirror_normal_update
        AFTER UPDATE OF quantity ON world_inventory
        WHEN (SELECT world_key FROM worlds WHERE id=NEW.world_id)='normal'
        BEGIN
            UPDATE inventory SET quantity=NEW.quantity WHERE player_id=NEW.player_id AND item_name=NEW.item_name;
        END;

        CREATE TRIGGER world_inventory_ledger_no_update
        BEFORE UPDATE ON world_inventory_ledger
        BEGIN SELECT RAISE(ABORT, 'world inventory ledger is append-only'); END;
        CREATE TRIGGER world_inventory_ledger_no_delete
        BEFORE DELETE ON world_inventory_ledger
        BEGIN SELECT RAISE(ABORT, 'world inventory ledger is append-only'); END;
    `);
}

module.exports = { id: 9, name: 'world-scoped-inventory-ledger', up };
