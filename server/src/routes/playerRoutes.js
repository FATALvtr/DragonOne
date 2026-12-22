
const express = require('express');
const router = express.Router();

const db = require('../database/database');
const autenticar = require('../middleware/authMiddleware');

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
    const dragons = db.prepare(`
        
SELECT
    pd.id AS ownership_id,
    d.id AS dragon_id,
    d.name,
    d.element AS primary_element,
    (
        SELECT GROUP_CONCAT(de.element, ', ')
        FROM dragon_elements de
        WHERE de.dragon_id = d.id
    ) AS elements,
    d.rarity,
    d.description,
    d.base_power,
    pd.level,
    pd.experience,
    pd.obtained_at,
    pd.habitat_id
FROM player_dragons pd
INNER JOIN dragons d ON d.id = pd.dragon_id
WHERE pd.player_id = ?
ORDER BY pd.id ASC

    `).all(req.usuario.id);

    res.json({
        total: dragons.length,
        dragons
    });
});

// TREINAR DRAGÃO
router.post('/my-dragons/:ownershipId/train', autenticar, (req, res) => {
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
    const resources = db.prepare(`
        SELECT item_name, quantity
        FROM inventory
        WHERE player_id = ?
    `).all(req.usuario.id);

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
        resources: saldo
    });
});

// ALIMENTAR DRAGÃO
router.post('/my-dragons/:ownershipId/feed', autenticar, (req, res) => {
    const ownershipId = Number(req.params.ownershipId);

    if (!Number.isSafeInteger(ownershipId) || ownershipId <= 0) {
        return res.status(400).json({
            mensagem: 'Identificador inválido.'
        });
    }

    try {
        db.exec('BEGIN IMMEDIATE');

        const dragon = db.prepare(`
            SELECT pd.id, pd.level, pd.experience,
                   d.name, d.base_power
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

        const resultado = db.prepare(`
            UPDATE inventory
            SET quantity = quantity - 20
            WHERE player_id = ?
              AND item_name = 'comida'
              AND quantity >= 20
        `).run(req.usuario.id);

        if (resultado.changes !== 1) {
            db.exec('ROLLBACK');

            return res.status(400).json({
                mensagem: 'Comida insuficiente.'
            });
        }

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
            FROM inventory
            WHERE player_id = ? AND item_name = 'comida'
        `).get(req.usuario.id);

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
router.patch('/my-dragons/:ownershipId/habitat', autenticar, (req, res) => {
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
                SET habitat_id = NULL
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
            SET habitat_id = ?
            WHERE id = ? AND player_id = ?
        `).run(habitatId, ownershipId, req.usuario.id);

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
