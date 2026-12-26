const crypto = require('node:crypto');
const db = require('../database/database');

class ShopError extends Error {
    constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

function getWorld(playerId, worldKey) {
    const world = db.prepare(`SELECT w.id FROM worlds w JOIN player_world_progress pwp
        ON pwp.world_id=w.id AND pwp.player_id=? AND pwp.state='active'
        WHERE w.world_key=? AND w.availability='active'`).get(playerId, worldKey);
    if (!world) throw new ShopError(404, 'WORLD_NOT_ACTIVE', 'Mundo ativo não encontrado.');
    return world;
}

function getInventory(playerId, worldKey) {
    const world = getWorld(playerId, worldKey);
    const items = db.prepare(`SELECT item_name,quantity,updated_at FROM world_inventory
        WHERE player_id=? AND world_id=? ORDER BY item_name`).all(playerId, world.id);
    return { worldKey, items };
}

function listOffers(playerId, worldKey) {
    const world = getWorld(playerId, worldKey);
    return db.prepare(`SELECT id,offer_key,title,reward_item_name,reward_quantity,price_json,remaining_stock,max_per_player
        FROM world_shop_offers WHERE world_id=? AND enabled=1 ORDER BY offer_key`).all(world.id).map(offer => {
        const price = JSON.parse(offer.price_json);
        const purchased = db.prepare('SELECT COALESCE(SUM(quantity),0) quantity FROM player_shop_purchases WHERE player_id=? AND world_id=? AND offer_id=?')
            .get(playerId, world.id, offer.id).quantity;
        const missingResources = Object.entries(price).filter(([item, amount]) =>
            (db.prepare('SELECT quantity FROM world_inventory WHERE player_id=? AND world_id=? AND item_name=?')
                .get(playerId, world.id, item)?.quantity ?? 0) < amount).map(([item]) => item);
        const missing = [];
        if (offer.remaining_stock === 0) missing.push('stock');
        if (offer.max_per_player !== null && purchased >= offer.max_per_player) missing.push('limit');
        if (missingResources.length) missing.push('resources');
        return { offerKey: offer.offer_key, title: offer.title, reward: { itemName: offer.reward_item_name,
            quantity: offer.reward_quantity }, price, remainingStock: offer.remaining_stock,
            maxPerPlayer: offer.max_per_player, purchased, canPurchase: missing.length === 0, missing, missingResources };
    });
}

function purchaseOffer({ playerId, worldKey, offerKey, quantity }) {
    if (!Number.isSafeInteger(quantity) || quantity < 1) throw new ShopError(400, 'INVALID_QUANTITY', 'Quantidade inválida.');
    db.exec('BEGIN IMMEDIATE');
    try {
        const world = getWorld(playerId, worldKey);
        const offer = db.prepare(`SELECT * FROM world_shop_offers WHERE world_id=? AND offer_key=? AND enabled=1`)
            .get(world.id, offerKey);
        if (!offer) throw new ShopError(404, 'OFFER_NOT_FOUND', 'Oferta indisponível neste mundo.');
        if (offer.remaining_stock !== null && quantity > offer.remaining_stock)
            throw new ShopError(409, 'INSUFFICIENT_STOCK', 'Estoque insuficiente para a quantidade solicitada.');
        const purchased = db.prepare('SELECT COALESCE(SUM(quantity),0) quantity FROM player_shop_purchases WHERE player_id=? AND world_id=? AND offer_id=?')
            .get(playerId, world.id, offer.id).quantity;
        if (offer.max_per_player !== null && purchased + quantity > offer.max_per_player)
            throw new ShopError(409, 'PLAYER_PURCHASE_LIMIT', 'A quantidade excede o limite configurado para este jogador.');
        const price = JSON.parse(offer.price_json);
        const rewardQuantity = offer.reward_quantity * quantity;
        if (!Number.isSafeInteger(rewardQuantity)) throw new ShopError(400, 'INVALID_QUANTITY', 'Quantidade total excede o limite suportado.');
        const unitPrices = Object.entries(price);
        for (const [item, unitAmount] of unitPrices) {
            const total = unitAmount * quantity;
            if (!Number.isSafeInteger(total)) throw new ShopError(400, 'INVALID_QUANTITY', 'Custo total excede o limite suportado.');
            const balance = db.prepare('SELECT quantity FROM world_inventory WHERE player_id=? AND world_id=? AND item_name=?')
                .get(playerId, world.id, item)?.quantity ?? 0;
            if (balance < total) throw new ShopError(409, 'INSUFFICIENT_RESOURCES', `Recursos insuficientes: ${item}.`);
        }
        const currentRewardBalance = db.prepare('SELECT quantity FROM world_inventory WHERE player_id=? AND world_id=? AND item_name=?')
            .get(playerId, world.id, offer.reward_item_name)?.quantity ?? 0;
        if (!Number.isSafeInteger(currentRewardBalance + rewardQuantity))
            throw new ShopError(409, 'INVENTORY_LIMIT', 'Saldo resultante excede o limite suportado.');
        const purchase = db.prepare(`INSERT INTO player_shop_purchases(player_id,world_id,offer_id,offer_key,quantity,
            unit_price_snapshot_json,reward_item_name_snapshot,reward_quantity_snapshot) VALUES(?,?,?,?,?,?,?,?)`)
            .run(playerId, world.id, offer.id, offer.offer_key, quantity, offer.price_json, offer.reward_item_name, offer.reward_quantity);
        const purchaseId = Number(purchase.lastInsertRowid);
        if (offer.remaining_stock !== null) {
            const changed = db.prepare(`UPDATE world_shop_offers SET remaining_stock=remaining_stock-?,updated_at=CURRENT_TIMESTAMP
                WHERE id=? AND remaining_stock>=?`).run(quantity, offer.id, quantity).changes;
            if (changed !== 1) throw new ShopError(409, 'INSUFFICIENT_STOCK', 'Estoque foi alterado por outra compra.');
        }
        const getBalance = db.prepare('SELECT quantity FROM world_inventory WHERE player_id=? AND world_id=? AND item_name=?');
        const spend = db.prepare(`UPDATE world_inventory SET quantity=quantity-?,updated_at=CURRENT_TIMESTAMP
            WHERE player_id=? AND world_id=? AND item_name=? AND quantity>=?`);
        const ledger = db.prepare(`INSERT INTO world_inventory_ledger(player_id,world_id,item_name,delta,balance_after,source_type,source_id)
            VALUES(?,?,?,?,?,?,?)`);
        for (const [item, unitAmount] of unitPrices) {
            const amount = unitAmount * quantity;
            if (!amount) continue;
            if (spend.run(amount, playerId, world.id, item, amount).changes !== 1)
                throw new ShopError(409, 'INSUFFICIENT_RESOURCES', `Recursos insuficientes: ${item}.`);
            ledger.run(playerId, world.id, item, -amount, getBalance.get(playerId, world.id, item).quantity,
                'shop.purchase', String(purchaseId));
        }
        db.prepare(`INSERT INTO world_inventory(player_id,world_id,item_name,quantity) VALUES(?,?,?,?)
            ON CONFLICT(player_id,world_id,item_name) DO UPDATE SET quantity=world_inventory.quantity+excluded.quantity,
            updated_at=CURRENT_TIMESTAMP`).run(playerId, world.id, offer.reward_item_name, rewardQuantity);
        ledger.run(playerId, world.id, offer.reward_item_name, rewardQuantity,
            getBalance.get(playerId, world.id, offer.reward_item_name).quantity, 'shop.reward', String(purchaseId));
        db.prepare(`INSERT INTO audit_events(actor_player_id,action,entity_type,entity_id,outcome,correlation_id,details_json)
            VALUES(?,?,?,?,?,?,?)`).run(playerId, 'shop.purchase', 'player_shop_purchases', String(purchaseId), 'success',
            crypto.randomUUID(), JSON.stringify({ worldKey, offerKey, quantity, rewardItemName: offer.reward_item_name }));
        db.exec('COMMIT');
        return { purchaseId, worldKey, offerKey, quantity, reward: { itemName: offer.reward_item_name, quantity: rewardQuantity }, price };
    } catch (error) {
        if (db.isTransaction) db.exec('ROLLBACK');
        throw error;
    }
}

module.exports = { ShopError, getInventory, listOffers, purchaseOffer };
