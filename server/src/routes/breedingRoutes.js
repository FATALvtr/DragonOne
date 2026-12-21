
const express = require('express');
const router = express.Router();

const db = require('../database/database');
const autenticar = require('../middleware/authMiddleware');

// ======================================
// INICIAR REPRODUÇÃO
// ======================================

router.post('/start', autenticar, (req, res) => {
    const { parent1Id, parent2Id } = req.body;
    const playerId = req.usuario.id;

    if (
        !Number.isInteger(parent1Id) ||
        !Number.isInteger(parent2Id) ||
        parent1Id <= 0 ||
        parent2Id <= 0
    ) {
        return res.status(400).json({
            mensagem: 'Informe os IDs válidos dos dois dragões.'
        });
    }

    if (parent1Id === parent2Id) {
        return res.status(400).json({
            mensagem: 'Escolha dois dragões diferentes.'
        });
    }

    try {
        // Verificar se os dois dragões pertencem ao jogador.
        const pais = db.prepare(`
            SELECT
                pd.id,
                pd.dragon_id,
                pd.level,
                d.name,
                d.rarity
            FROM player_dragons pd
            JOIN dragons d ON d.id = pd.dragon_id
            WHERE pd.player_id = ?
            AND pd.id IN (?, ?)
        `).all(playerId, parent1Id, parent2Id);

        if (pais.length !== 2) {
            return res.status(404).json({
                mensagem: 'Um ou ambos os dragões não foram encontrados.'
            });
        }

        if (pais.some(pai => pai.level < 4)) {
            return res.status(400).json({
                mensagem: 'Os dois dragões precisam estar no nível 4 ou superior.'
            });
        }

        // Verificar se algum pai já está reproduzindo.
        const paiOcupado = db.prepare(`
            SELECT id
            FROM breeding_sessions
            WHERE player_id = ?
            AND status = 'breeding'
            AND (parent1_id IN (?, ?) OR parent2_id IN (?, ?))
            LIMIT 1
        `).get(
            playerId,
            parent1Id,
            parent2Id,
            parent1Id,
            parent2Id
        );

        if (paiOcupado) {
            return res.status(409).json({
                mensagem: 'Um dos dragões já está em reprodução.'
            });
        }

        // Buscar a receita, independentemente da ordem dos pais.
        const receita = db.prepare(`
            SELECT *
            FROM breeding_recipes
            WHERE (
                parent1_dragon_id = ?
                AND parent2_dragon_id = ?
            )
            OR (
                parent1_dragon_id = ?
                AND parent2_dragon_id = ?
            )
            LIMIT 1
        `).get(
            pais[0].dragon_id,
            pais[1].dragon_id,
            pais[1].dragon_id,
            pais[0].dragon_id
        );

        if (!receita) {
            return res.status(400).json({
                mensagem: 'Não existe uma receita cadastrada para essa combinação.'
            });
        }

        // Verificar se existem resultados habilitados.
        const resultados = db.prepare(`
            SELECT id
            FROM breeding_recipe_results
            WHERE recipe_id = ?
            AND enabled = 1
        `).all(receita.id);

        if (resultados.length === 0) {
            return res.status(400).json({
                mensagem: 'Essa receita não possui resultados disponíveis.'
            });
        }

        // Criar sessão.
        db.exec('BEGIN IMMEDIATE');

        try {
            const sessao = db.prepare(`
                INSERT INTO breeding_sessions (
                    player_id,
                    parent1_id,
                    parent2_id,
                    status,
                    finishes_at
                )
                VALUES (
                    ?, ?, ?, 'breeding',
                    datetime('now', '+' || ? || ' seconds')
                )
            `).run(
                playerId,
                parent1Id,
                parent2Id,
                receita.breeding_seconds
            );

            db.exec('COMMIT');

            return res.status(201).json({
                mensagem: 'Reprodução iniciada com sucesso!',
                reproducao: {
                    id: Number(sessao.lastInsertRowid),
                    status: 'breeding',
                    duracao_segundos: receita.breeding_seconds,
                    termina_em: db.prepare(`
                        SELECT finishes_at
                        FROM breeding_sessions
                        WHERE id = ?
                    `).get(Number(sessao.lastInsertRowid)).finishes_at
                },
                pais: pais.map(pai => ({
                    nome: pai.name,
                    nivel: pai.level
                }))
            });

        } catch (error) {
            db.exec('ROLLBACK');
            throw error;
        }

    } catch (error) {
        console.error('Erro ao iniciar reprodução:', error);

        return res.status(500).json({
            mensagem: 'Erro interno ao iniciar reprodução.'
        });
    }
});

// ======================================
// FINALIZAR REPRODUÇÃO E GERAR O OVO
// ======================================

router.post('/:breedingId/complete', autenticar, (req, res) => {
    const breedingId = Number(req.params.breedingId);
    const playerId = req.usuario.id;

    if (!Number.isInteger(breedingId) || breedingId <= 0) {
        return res.status(400).json({
            mensagem: 'ID de reprodução inválido.'
        });
    }

    try {
        db.exec('BEGIN IMMEDIATE');

        try {
            const sessao = db.prepare(`
                SELECT *
                FROM breeding_sessions
                WHERE id = ?
                AND player_id = ?
            `).get(breedingId, playerId);

            if (!sessao) {
                db.exec('ROLLBACK');

                return res.status(404).json({
                    mensagem: 'Reprodução não encontrada.'
                });
            }

            if (sessao.status !== 'breeding') {
                db.exec('ROLLBACK');

                return res.status(400).json({
                    mensagem: 'Essa reprodução já foi finalizada ou cancelada.'
                });
            }

            const tempo = db.prepare(`
                SELECT
                    CASE
                        WHEN datetime('now') >= datetime(?)
                        THEN 1
                        ELSE 0
                    END AS terminou
            `).get(sessao.finishes_at);

            if (!tempo.terminou) {
                db.exec('ROLLBACK');

                return res.status(400).json({
                    mensagem: 'A reprodução ainda não terminou.',
                    termina_em: sessao.finishes_at
                });
            }

            // Verificar se já existe resultado forçado pelo administrador.
            let resultado = null;

            if (sessao.selected_offspring_dragon_id) {
                resultado = db.prepare(`
                    SELECT id, name, rarity
                    FROM dragons
                    WHERE id = ?
                `).get(sessao.selected_offspring_dragon_id);

                if (!resultado) {
                    throw new Error('Resultado administrativo inválido.');
                }
            } else {
                // Recuperar os dragões originais dos pais.
                const pais = db.prepare(`
                    SELECT dragon_id
                    FROM player_dragons
                    WHERE id IN (?, ?)
                    AND player_id = ?
                `).all(
                    sessao.parent1_id,
                    sessao.parent2_id,
                    playerId
                );

                if (pais.length !== 2) {
                    throw new Error('Não foi possível recuperar os pais.');
                }

                const receita = db.prepare(`
                    SELECT id, incubation_seconds
                    FROM breeding_recipes
                    WHERE (
                        parent1_dragon_id = ?
                        AND parent2_dragon_id = ?
                    )
                    OR (
                        parent1_dragon_id = ?
                        AND parent2_dragon_id = ?
                    )
                    LIMIT 1
                `).get(
                    pais[0].dragon_id,
                    pais[1].dragon_id,
                    pais[1].dragon_id,
                    pais[0].dragon_id
                );

                if (!receita) {
                    throw new Error('Receita de reprodução não encontrada.');
                }

                const resultados = db.prepare(`
                    SELECT
                        brr.offspring_dragon_id,
                        brr.weight,
                        d.name,
                        d.rarity
                    FROM breeding_recipe_results brr
                    JOIN dragons d
                        ON d.id = brr.offspring_dragon_id
                    WHERE brr.recipe_id = ?
                    AND brr.enabled = 1
                    AND brr.weight > 0
                `).all(receita.id);

                if (resultados.length === 0) {
                    throw new Error('Nenhum resultado disponível para essa receita.');
                }

                // Sorteio proporcional aos pesos cadastrados.
                const pesoTotal = resultados.reduce(
                    (total, item) => total + item.weight,
                    0
                );

                let sorteio = Math.random() * pesoTotal;

                resultado = resultados[resultados.length - 1];

                for (const item of resultados) {
                    sorteio -= item.weight;

                    if (sorteio < 0) {
                        resultado = item;
                        break;
                    }
                }

                resultado.id = resultado.offspring_dragon_id;
            }

            // Criar o ovo e bloquear o resultado na mesma transação.
            const receitaFinal = db.prepare(`
                SELECT incubation_seconds
                FROM breeding_recipes
                WHERE (
                    parent1_dragon_id = (
                        SELECT dragon_id
                        FROM player_dragons
                        WHERE id = ?
                    )
                    AND parent2_dragon_id = (
                        SELECT dragon_id
                        FROM player_dragons
                        WHERE id = ?
                    )
                )
                OR (
                    parent1_dragon_id = (
                        SELECT dragon_id
                        FROM player_dragons
                        WHERE id = ?
                    )
                    AND parent2_dragon_id = (
                        SELECT dragon_id
                        FROM player_dragons
                        WHERE id = ?
                    )
                )
                LIMIT 1
            `).get(
                sessao.parent1_id,
                sessao.parent2_id,
                sessao.parent1_id,
                sessao.parent2_id
            );

            if (!receitaFinal) {
                throw new Error('Configuração de incubação não encontrada.');
            }

            const ovo = db.prepare(`
                INSERT INTO eggs (
                    breeding_id,
                    dragon_id,
                    status,
                    finishes_at
                )
                VALUES (
                    ?, ?, 'incubating',
                    datetime('now', '+' || ? || ' seconds')
                )
            `).run(
                breedingId,
                resultado.id,
                receitaFinal.incubation_seconds
            );

            db.prepare(`
                UPDATE breeding_sessions
                SET
                    status = 'completed',
                    selected_offspring_dragon_id = ?,
                    result_locked_at = CURRENT_TIMESTAMP
                WHERE id = ?
            `).run(resultado.id, breedingId);

            db.exec('COMMIT');

            return res.json({
                mensagem: 'Reprodução concluída! Um ovo foi gerado.',
                ovo: {
                    id: Number(ovo.lastInsertRowid),
                    dragon_id: resultado.id,
                    nome: resultado.name,
                    raridade: resultado.rarity,
                    status: 'incubating',
                    incubacao_segundos: receitaFinal.incubation_seconds
                }
            });

        } catch (error) {
            db.exec('ROLLBACK');
            throw error;
        }

    } catch (error) {
        console.error('Erro ao finalizar reprodução:', error);

        return res.status(500).json({
            mensagem: 'Erro interno ao finalizar reprodução.'
        });
    }
});

// ======================================
// EXPORTAR ROTAS
// ======================================

module.exports = router;
