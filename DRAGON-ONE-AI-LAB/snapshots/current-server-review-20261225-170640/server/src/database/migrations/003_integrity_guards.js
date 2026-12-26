function up(db) {
    const invalid = {
        negativeInventory: db.prepare('SELECT COUNT(*) n FROM inventory WHERE quantity < 0').get().n,
        invalidCapacity: db.prepare('SELECT COUNT(*) n FROM habitats WHERE capacity < 1').get().n,
        invalidProgress: db.prepare('SELECT COUNT(*) n FROM player_dragons WHERE level < 1 OR experience < 0').get().n,
        wrongHabitatOwner: db.prepare(`
            SELECT COUNT(*) n FROM player_dragons pd
            JOIN habitats h ON h.id=pd.habitat_id JOIN islands i ON i.id=h.island_id
            WHERE i.player_id <> pd.player_id
        `).get().n,
        wrongBreedingOwner: db.prepare(`
            SELECT COUNT(*) n FROM breeding_sessions bs
            JOIN player_dragons p1 ON p1.id=bs.parent1_id
            JOIN player_dragons p2 ON p2.id=bs.parent2_id
            WHERE p1.player_id <> bs.player_id OR p2.player_id <> bs.player_id
        `).get().n,
        duplicateActiveParents: db.prepare(`
            SELECT COUNT(*) n FROM breeding_sessions a JOIN breeding_sessions b
            ON a.id < b.id AND a.player_id=b.player_id AND a.status='breeding' AND b.status='breeding'
            AND (a.parent1_id IN (b.parent1_id,b.parent2_id) OR a.parent2_id IN (b.parent1_id,b.parent2_id))
        `).get().n
    };
    const violations = Object.entries(invalid).filter(([, count]) => count > 0);
    if (violations.length) {
        throw new Error(`Dados legados violam invariantes (${violations.map(([name, count]) => `${name}:${count}`).join(', ')}).`);
    }

    db.exec(`
        CREATE TRIGGER inventory_nonnegative_insert
        BEFORE INSERT ON inventory WHEN NEW.quantity < 0
        BEGIN SELECT RAISE(ABORT, 'inventory quantity cannot be negative'); END;
        CREATE TRIGGER inventory_nonnegative_update
        BEFORE UPDATE OF quantity ON inventory WHEN NEW.quantity < 0
        BEGIN SELECT RAISE(ABORT, 'inventory quantity cannot be negative'); END;

        CREATE TRIGGER habitat_capacity_positive_insert
        BEFORE INSERT ON habitats WHEN NEW.capacity < 1
        BEGIN SELECT RAISE(ABORT, 'habitat capacity must be positive'); END;
        CREATE TRIGGER habitat_capacity_positive_update
        BEFORE UPDATE OF capacity ON habitats WHEN NEW.capacity < 1
        BEGIN SELECT RAISE(ABORT, 'habitat capacity must be positive'); END;

        CREATE TRIGGER player_dragon_progress_insert
        BEFORE INSERT ON player_dragons WHEN NEW.level < 1 OR NEW.experience < 0
        BEGIN SELECT RAISE(ABORT, 'dragon progress is invalid'); END;
        CREATE TRIGGER player_dragon_progress_update
        BEFORE UPDATE OF level, experience ON player_dragons WHEN NEW.level < 1 OR NEW.experience < 0
        BEGIN SELECT RAISE(ABORT, 'dragon progress is invalid'); END;

        CREATE TRIGGER habitat_owner_insert
        BEFORE INSERT ON player_dragons WHEN NEW.habitat_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM habitats h JOIN islands i ON i.id=h.island_id
            WHERE h.id=NEW.habitat_id AND i.player_id=NEW.player_id
        )
        BEGIN SELECT RAISE(ABORT, 'habitat belongs to another player'); END;
        CREATE TRIGGER habitat_owner_update
        BEFORE UPDATE OF habitat_id, player_id ON player_dragons
        WHEN NEW.habitat_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM habitats h JOIN islands i ON i.id=h.island_id
            WHERE h.id=NEW.habitat_id AND i.player_id=NEW.player_id
        )
        BEGIN SELECT RAISE(ABORT, 'habitat belongs to another player'); END;
        CREATE TRIGGER habitat_owner_update_island
        BEFORE UPDATE OF player_id ON islands
        WHEN EXISTS (
            SELECT 1 FROM habitats h JOIN player_dragons pd ON pd.habitat_id=h.id
            WHERE h.island_id=OLD.id AND pd.player_id<>NEW.player_id
        )
        BEGIN SELECT RAISE(ABORT, 'island change would invalidate habitat ownership'); END;

        CREATE TRIGGER breeding_parent_owner_insert
        BEFORE INSERT ON breeding_sessions WHEN NOT EXISTS (
            SELECT 1 FROM player_dragons p1, player_dragons p2
            WHERE p1.id=NEW.parent1_id AND p2.id=NEW.parent2_id
              AND p1.player_id=NEW.player_id AND p2.player_id=NEW.player_id
        )
        BEGIN SELECT RAISE(ABORT, 'breeding parents must belong to player'); END;
        CREATE TRIGGER breeding_owner_guard_dragon
        BEFORE UPDATE OF player_id ON player_dragons
        WHEN EXISTS (
            SELECT 1 FROM breeding_sessions bs
            WHERE (bs.parent1_id=OLD.id OR bs.parent2_id=OLD.id) AND bs.player_id<>NEW.player_id
        )
        BEGIN SELECT RAISE(ABORT, 'dragon ownership change would invalidate breeding session'); END;
        CREATE TRIGGER breeding_parent_owner_update
        BEFORE UPDATE OF player_id, parent1_id, parent2_id ON breeding_sessions
        WHEN NOT EXISTS (
            SELECT 1 FROM player_dragons p1, player_dragons p2
            WHERE p1.id=NEW.parent1_id AND p2.id=NEW.parent2_id
              AND p1.player_id=NEW.player_id AND p2.player_id=NEW.player_id
        )
        BEGIN SELECT RAISE(ABORT, 'breeding parents must belong to player'); END;

        CREATE TRIGGER breeding_parent_single_active_insert
        BEFORE INSERT ON breeding_sessions WHEN NEW.status='breeding' AND EXISTS (
            SELECT 1 FROM breeding_sessions old
            WHERE old.player_id=NEW.player_id AND old.status='breeding'
              AND (old.parent1_id IN (NEW.parent1_id, NEW.parent2_id)
                OR old.parent2_id IN (NEW.parent1_id, NEW.parent2_id))
        )
        BEGIN SELECT RAISE(ABORT, 'breeding parent already active'); END;
        CREATE TRIGGER breeding_parent_single_active_update
        BEFORE UPDATE OF player_id, parent1_id, parent2_id, status ON breeding_sessions
        WHEN NEW.status='breeding' AND EXISTS (
            SELECT 1 FROM breeding_sessions old
            WHERE old.id<>NEW.id AND old.player_id=NEW.player_id AND old.status='breeding'
              AND (old.parent1_id IN (NEW.parent1_id, NEW.parent2_id)
                OR old.parent2_id IN (NEW.parent1_id, NEW.parent2_id))
        )
        BEGIN SELECT RAISE(ABORT, 'breeding parent already active'); END;
    `);
}

module.exports = { id: 3, name: 'integrity-guards', up };
