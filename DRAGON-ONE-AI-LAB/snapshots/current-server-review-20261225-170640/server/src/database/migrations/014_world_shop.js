function up(db) {
    db.exec(`
        CREATE TABLE world_shop_offers (
            id INTEGER PRIMARY KEY,
            world_id INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
            offer_key TEXT NOT NULL,
            title TEXT NOT NULL,
            reward_item_name TEXT NOT NULL,
            reward_quantity INTEGER NOT NULL CHECK(reward_quantity>0),
            price_json TEXT NOT NULL CHECK(json_valid(price_json)),
            remaining_stock INTEGER CHECK(remaining_stock IS NULL OR remaining_stock>=0),
            max_per_player INTEGER CHECK(max_per_player IS NULL OR max_per_player>0),
            enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(world_id,offer_key)
        );
        CREATE INDEX idx_world_shop_offers ON world_shop_offers(world_id,enabled,offer_key);
        CREATE TABLE player_shop_purchases (
            id INTEGER PRIMARY KEY,
            player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE RESTRICT,
            world_id INTEGER NOT NULL REFERENCES worlds(id) ON DELETE RESTRICT,
            offer_id INTEGER NOT NULL REFERENCES world_shop_offers(id) ON DELETE RESTRICT,
            offer_key TEXT NOT NULL,
            quantity INTEGER NOT NULL CHECK(quantity>0),
            unit_price_snapshot_json TEXT NOT NULL CHECK(json_valid(unit_price_snapshot_json)),
            reward_item_name_snapshot TEXT NOT NULL,
            reward_quantity_snapshot INTEGER NOT NULL CHECK(reward_quantity_snapshot>0),
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX idx_player_shop_purchases ON player_shop_purchases(player_id,world_id,offer_id);
        CREATE TRIGGER shop_purchase_scope_insert BEFORE INSERT ON player_shop_purchases BEGIN
            SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM world_shop_offers o
                WHERE o.id=NEW.offer_id AND o.world_id=NEW.world_id AND o.offer_key=NEW.offer_key)
            THEN RAISE(ABORT,'shop purchase must match world offer') END;
        END;
        CREATE TRIGGER shop_purchase_no_update BEFORE UPDATE ON player_shop_purchases
            BEGIN SELECT RAISE(ABORT,'shop purchase history is append-only'); END;
        CREATE TRIGGER shop_purchase_no_delete BEFORE DELETE ON player_shop_purchases
            BEGIN SELECT RAISE(ABORT,'shop purchase history is append-only'); END;
    `);
}

module.exports = { id: 14, name: 'world-shop-offers', up };
