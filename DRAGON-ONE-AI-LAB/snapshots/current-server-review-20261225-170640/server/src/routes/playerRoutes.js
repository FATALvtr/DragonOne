
const express = require('express');
const router = express.Router();

const db = require('../database/database');
const autenticar = require('../middleware/authMiddleware');
const idempotency = require('../middleware/idempotency');
const { validatePathIds } = require('../validation/requestValidation');
const { EvolutionError, listEvolutions, evolveDragon } = require('../services/dragonEvolutionService');

router.get('/evolutions', autenticar, (req, res) => {
    const worldKey = typeof req.query.worldKey === 'string' ? req.query.worldKey : 'normal';
    try { return res.json({ worldKey, evolutions: listEvolutions(req.usuario.id, worldKey) }); }
    catch (error) {
        if (error instanceof EvolutionError) return res.status(error.status).json({ code: error.code, mensagem: error.message });
        throw error;
    }
});

router.post('/my-dragons/:ownershipId/evolve', autenticar, validatePathIds('ownershipId'), idempotency, (req, res) => {
    const ownershipId = Number(req.params.ownershipId);
    const { worldKey = 'normal', ruleKey } = req.body ?? {};
    if (typeof worldKey !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,79}$/.test(worldKey) ||
        typeof ruleKey !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,79}$/.test(ruleKey))
        return res.status(400).json({ mensagem: 'Mundo e regra de evolução válidos são obrigatórios.' });
    try { return res.json({ mensagem: 'Evolução concluída.', evolution: evolveDragon({
        playerId: req.usuario.id, worldKey, ownershipId, ruleKey,
    }) }); }
    catch (error) {
        if (error instanceof EvolutionError) return res.status(error.status).json({ code: error.code, mensagem: error.message });
        return res.status(500).json({ mensagem: 'Erro interno ao evoluir dragão.' });
    }
});

// CONSULTAR PERFIL
router.get('/me', autenticar, (req, res) => {
    const jogador = db.prepare(`
        SELECT id, username, email, role, level, experience, created_at
        FROM players
        WHERE id = ?
    `).get(req.usuario.id);

    if (!jogador) {
        return res.status(404).json({
            mensagem: 'Jogador não encontrado.'
        });
    }

    res.json({
        mensagem: 'Perfil carregado com sucesso!',
        jogador
    });
});

// CONSULTAR COLEÇÃO
router.get('/my-dragons', autenticar, (req, res) => {
    const worldKey = typeof req.query.worldKey === 'string' ? req.query.worldKey : 'normal';
    const world = db.prepare(`SELECT w.id FROM worlds w
        JOIN player_world_progress pwp ON pwp.world_id=w.id AND pwp.player_id=? AND pwp.state='active'
        WHERE w.world_key=? AND w.availability='active'`).get(req.usuario.id, worldKey);
    if (!world) return res.status(404).json({ mensagem: 'Mundo ativo não encontrado.' });
    const dragons = db.prepare(`
        
SELECT
    pd.id AS ownership_id,
    d.id AS dragon_id,
    COALESCE(c.name, d.name) AS name,
    d.element AS primary_element,
    (
        SELECT GROUP_CONCAT(de.element, ', ')
        FROM dragon_elements de
        WHERE de.dragon_id = d.id
    ) AS elements,
    COALESCE(c.rarity, d.rarity) AS rarity,
    COALESCE(c.description, d.description) AS description,
    c.catalog_key,
    c.class_key,
    c.appearance_json,
    c.stats_json,
    d.base_power,
    pd.level,
    pd.experience,
    pd.obtained_at,
    pd.habitat_id,
    pd.world_habitat_id
FROM player_dragons pd
INNER JOIN dragons d ON d.id = pd.dragon_id
LEFT JOIN world_dragon_catalog c ON c.id=pd.world_catalog_id AND c.world_id=pd.world_id
WHERE pd.player_id = ? AND pd.world_id = ?
ORDER BY pd.id ASC

    `).all(req.usuario.id, world.id);

    res.json({
        worldKey,
        total: dragons.length,
        dragons
    });
});

// TREINAR DRAGÃO
router.post('/my-dragons/:ownershipId/train', autenticar, validatePathIds('ownershipId'), idempotency, (req, res) => {
    const ownershipId = Number(req.params.ownershipId);

    if (!Number.isSafeInteger(ownershipId) || ownershipId <= 0) {
        return res.status(400).json({
            mensagem: 'Identificador inválido.'
        });
    }

    const dragon = db.prepare(`
        SELECT pd.id, pd.level, pd.experience,
               d.name, d.base_power
        FROM player_dragons pd
        INNER JOIN dragons d ON d.id = pd.dragon_id
        WHERE pd.id = ? AND pd.player_id = ?
    `).get(ownershipId, req.usuario.id);

    if (!dragon) {
        return res.status(404).json({
            mensagem: 'Dragão não encontrado.'
        });
    }

    const xpTotal = dragon.experience + 10;
    const novoNivel = dragon.level + Math.floor(xpTotal / 100);
    const experienciaRestante = xpTotal % 100;

    db.prepare(`
        UPDATE player_dragons
        SET level = ?, experience = ?
        WHERE id = ? AND player_id = ?
    `).run(novoNivel, experienciaRestante, ownershipId, req.usuario.id);

    res.json({
        mensagem: 'Treinamento concluído!',
        dragon: {
            id: dragon.id,
            name: dragon.name,
            level: novoNivel,
            experience: experienciaRestante,
            power: dragon.base_power + ((novoNivel - 1) * 5)
        }
    });
});

// CONSULTAR RECURSOS
router.get('/resources', autenticar, (req, res) => {
    const worldKey = typeof req.query.worldKey === 'string' ? req.query.worldKey : 'normal';
    const world = db.prepare(`SELECT w.id FROM worlds w JOIN player_world_progress pwp
        ON pwp.world_id=w.id AND pwp.player_id=? AND pwp.state='active'
        WHERE w.world_key=? AND w.availability='active'`).get(req.usuario.id, worldKey);
    if (!world) return res.status(404).json({ mensagem: 'Mundo ativo não encontrado.' });
    const resources = db.prepare(`
        SELECT item_name, quantity
        FROM world_inventory
        WHERE player_id = ? AND world_id=?
    `).all(req.usuario.id, world.id);

    const saldo = {
        ouro: 0,
        comida: 0,
        gemas: 0
    };

    for (const resource of resources) {
        saldo[resource.item_name] = resource.quantity;
    }

    res.json({
        mensagem: 'Recursos carregados com sucesso!',
        worldKey,
        resources: saldo
    });
});

// ALIMENTAR DRAGÃO
router.post('/my-dragons/:ownershipId/feed', autenticar, validatePathIds('ownershipId'), idempotency, (req, res) => {
    const ownershipId = Number(req.params.ownershipId);

    if (!Number.isSafeInteger(ownershipId) || ownershipId <= 0) {
        return res.status(400).json({
            mensagem: 'Identificador inválido.'
        });
    }

    try {
        db.exec('BEGIN IMMEDIATE');

        const dragon = db.prepare(`
            SELECT pd.id, pd.level, pd.experience, pd.world_id,
                   d.name, d.base_power
            FROM player_dragons pd
            INNER JOIN dragons d ON d.id = pd.dragon_id
            INNER JOIN worlds w ON w.id=pd.world_id AND w.availability='active'
            INNER JOIN player_world_progress pwp ON pwp.world_id=w.id AND pwp.player_id=pd.player_id AND pwp.state='active'
            WHERE pd.id = ? AND pd.player_id = ?
        `).get(ownershipId, req.usuario.id);

        if (!dragon) {
            db.exec('ROLLBACK');

            return res.status(404).json({
                mensagem: 'Dragão não encontrado na sua coleção.'
            });
        }

        const resultado = db.prepare(`
            UPDATE world_inventory
            SET quantity = quantity - 20, updated_at=CURRENT_TIMESTAMP
            WHERE player_id = ? AND world_id = ?
              AND item_name = 'comida'
              AND quantity >= 20
        `).run(req.usuario.id, dragon.world_id);

        if (resultado.changes !== 1) {
            db.exec('ROLLBACK');

            return res.status(400).json({
                mensagem: 'Comida insuficiente.'
            });
        }

        const food = db.prepare(`SELECT quantity FROM world_inventory
            WHERE player_id=? AND world_id=? AND item_name='comida'`).get(req.usuario.id, dragon.world_id);
        db.prepare(`INSERT INTO world_inventory_ledger(player_id,world_id,item_name,delta,balance_after,source_type,source_id)
            VALUES(?,?,'comida',-20,?,'dragon.feed',?)`).run(req.usuario.id, dragon.world_id, food.quantity, String(ownershipId));

        const xpTotal = dragon.experience + 10;
        const novoNivel = dragon.level + Math.floor(xpTotal / 100);
        const experienciaRestante = xpTotal % 100;

        db.prepare(`
            UPDATE player_dragons
            SET level = ?, experience = ?
            WHERE id = ? AND player_id = ?
        `).run(
            novoNivel,
            experienciaRestante,
            ownershipId,
            req.usuario.id
        );

        db.exec('COMMIT');

        const comidaRestante = db.prepare(`
            SELECT quantity
            FROM world_inventory
            WHERE player_id = ? AND world_id=? AND item_name = 'comida'
        `).get(req.usuario.id, dragon.world_id);

        res.json({
            mensagem: 'Dragão alimentado com sucesso!',
            dragon: {
                id: dragon.id,
                name: dragon.name,
                level: novoNivel,
                experience: experienciaRestante,
                power: dragon.base_power + ((novoNivel - 1) * 5)
            },
            comidaRestante: comidaRestante.quantity
        });

    } catch (error) {
        try {
            db.exec('ROLLBACK');
        } catch {}

        console.error('Erro ao alimentar dragão:', error);

        return res.status(500).json({
            mensagem: 'Erro interno ao alimentar dragão.'
        });
    }
});


// CONSULTAR ILHA E HABITATS
router.get('/island', autenticar, (req, res) => {
    const ilha = db.prepare(`
        SELECT id, name, level, created_at
        FROM islands
        WHERE player_id = ?
    `).get(req.usuario.id);

    if (!ilha) {
        return res.status(404).json({
            mensagem: 'Ilha não encontrada.'
        });
    }

    const habitats = db.prepare(`
        SELECT
            h.id,
            h.name,
            h.element,
            h.capacity,
            COUNT(pd.id) AS dragons_count
        FROM habitats h
        LEFT JOIN player_dragons pd
            ON pd.habitat_id = h.id
        WHERE h.island_id = ?
        GROUP BY h.id
        ORDER BY h.id
    `).all(ilha.id);

    res.json({
        mensagem: 'Ilha carregada com sucesso!',
        island: ilha,
        habitats
    });
});


module.exports = router;


 // POSICIONAR OU TRANSFERIR DRAGÃO
router.patch('/my-dragons/:ownershipId/habitat', autenticar, validatePathIds('ownershipId'), idempotency, (req, res) => {
    const ownershipId = Number(req.params.ownershipId);
    const habitatId = req.body.habitatId;

    if (!Number.isSafeInteger(ownershipId) || ownershipId <= 0) {
        return res.status(400).json({
            mensagem: 'Identificador do dragão inválido.'
        });
    }

    if (
        habitatId !== null &&
        (!Number.isSafeInteger(habitatId) || habitatId <= 0)
    ) {
        return res.status(400).json({
            mensagem: 'Identificador do habitat inválido.'
        });
    }

    try {
        db.exec('BEGIN IMMEDIATE');

        // Verificar se o dragão pertence ao jogador
        const dragon = db.prepare(`
            SELECT pd.id, pd.habitat_id, d.name, d.element
            FROM player_dragons pd
            INNER JOIN dragons d ON d.id = pd.dragon_id
            WHERE pd.id = ? AND pd.player_id = ?
        `).get(ownershipId, req.usuario.id);

        if (!dragon) {
            db.exec('ROLLBACK');
            return res.status(404).json({
                mensagem: 'Dragão não encontrado na sua coleção.'
            });
        }

        // habitatId null significa retirar o dragão do habitat
        if (habitatId === null) {
            db.prepare(`
                UPDATE player_dragons
                SET habitat_id = NULL, world_habitat_id = NULL
                WHERE id = ? AND player_id = ?
            `).run(ownershipId, req.usuario.id);

            db.exec('COMMIT');

            return res.json({
                mensagem: 'Dragão retirado do habitat!',
                dragon: dragon.name,
                habitat: null
            });
        }

        // Verificar se o habitat pertence à ilha do jogador
        const habitat = db.prepare(`
            SELECT h.id, h.name, h.element, h.capacity
            FROM habitats h
            INNER JOIN islands i ON i.id = h.island_id
            WHERE h.id = ? AND i.player_id = ?
        `).get(habitatId, req.usuario.id);

        if (!habitat) {
            db.exec('ROLLBACK');
            return res.status(404).json({
                mensagem: 'Habitat não encontrado na sua ilha.'
            });
        }
        
// Verificar se o dragão possui o elemento do habitat
const compatibilidade = db.prepare(`
    SELECT id
    FROM dragon_elements
    WHERE dragon_id = (
        SELECT dragon_id
        FROM player_dragons
        WHERE id = ? AND player_id = ?
    )
    AND element = ?
`).get(
    ownershipId,
    req.usuario.id,
    habitat.element
);

if (!compatibilidade) {
    db.exec('ROLLBACK');

    return res.status(400).json({
        mensagem: 'Este dragão não possui um elemento compatível com o habitat.',
        elementoHabitat: habitat.element
    });
}


        // Verificar capacidade, sem contar o próprio dragão
        const ocupacao = db.prepare(`
            SELECT COUNT(*) AS total
            FROM player_dragons
            WHERE habitat_id = ? AND id != ?
        `).get(habitatId, ownershipId);

        if (ocupacao.total >= habitat.capacity) {
            db.exec('ROLLBACK');
            return res.status(400).json({
                mensagem: 'Este habitat está cheio.'
            });
        }

        // Posicionar dragão
        db.prepare(`
            UPDATE player_dragons
            SET habitat_id = ?, world_habitat_id = (
                SELECT wh.id FROM world_habitats wh WHERE wh.legacy_habitat_id = ?
            )
            WHERE id = ? AND player_id = ?
        `).run(habitatId, habitatId, ownershipId, req.usuario.id);

        db.exec('COMMIT');

        return res.json({
            mensagem: 'Dragão posicionado com sucesso!',
            dragon: dragon.name,
            habitat: habitat.name,
            ocupacao: ocupacao.total + 1,
            capacidade: habitat.capacity
        });

    } catch (error) {
        try {
            db.exec('ROLLBACK');
        } catch {}

        console.error('Erro ao posicionar dragão:', error);

        return res.status(500).json({
            mensagem: 'Erro interno ao posicionar dragão.'
        });
    }
});

module.exports = router;
