function up(db) {
    db.exec(`
        ALTER TABLE player_buildings ADD COLUMN last_production_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP;
    `);
}

module.exports = { id: 11, name: 'world-building-production-state', up };
