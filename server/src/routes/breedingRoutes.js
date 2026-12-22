
const express = require('express');
const router = express.Router();

const db = require('../database/database');
const autenticar = require('../middleware/authMiddleware');

// ======================================
// LISTAR REPRODUÇÕES DO JOGADOR
// ======================================

router.get('/', autenticar, (req, res) => {
    const playerId = req.usuario.id;

    try {
        const sessoes = db.prepare(`
            SELECT
                bs.id,
                bs.status,
                bs.parent1_id,
                bs.parent2_id,
                bs.started_at,
                bs.finishes_at,
                bs.result_locked_at,
                bs.result_mode,
                CASE
                    WHEN bs.status = 'breeding'
                    AND datetime('now') >= datetime(bs.finishes_at)
                    THEN 1
                    ELSE 0
                END AS pronta
            FROM breeding_sessions bs
            WHERE bs.player_id = ?
            ORDER BY bs.id DESC
        `).all(playerId);

        const buscarPais = db.prepare(`
            SELECT
                pd.id AS ownership_id,
                pd.dragon_id,
                d.name AS nome,
                d.element AS elemento,
                pd.level AS nivel
            FROM player_dragons pd
            JOIN dragons d ON d.id = pd.dragon_id
            WHERE pd.id IN (?, ?)
            ORDER BY pd.id ASC
        `);

        const buscarOvo = db.prepare(`
            SELECT
                e.id,
                e.dragon_id,
                d.name AS nome,
                d.rarity AS raridade,
                e.status,
                e.started_at,
                e.finishes_at,
                e.hatched_at,
                CASE
                    WHEN e.status = 'incubating'
                    AND datetime('now') >= datetime(e.finishes_at)
                    THEN 1
                    ELSE 0
                END AS pronto,
                CASE
                    WHEN e.status = 'hatched' THEN 0
                    ELSE MAX(
                        0,
                        CAST(
                            strftime('%s', e.finishes_at)
                            - strftime('%s', 'now')
                            AS INTEGER
                        )
                    )
                END AS restante_segundos
            FROM eggs e
            JOIN dragons d ON d.id = e.dragon_id
            WHERE e.breeding_id = ?
        `);

        const reproducoes = sessoes.map(sessao => {
            const pais = buscarPais.all(
                sessao.parent1_id,
                sessao.parent2_id
            );

            const ovo = buscarOvo.get(sessao.id);

            return {
                id: sessao.id,
                status: sessao.status,
                iniciada_em: sessao.started_at,
                termina_em: sessao.finishes_at,
                concluida_em: sessao.result_locked_at,
                pronta: Boolean(sessao.pronta),
                resultado_forcado: sessao.result_mode === 'admin_forced',
                pais,
                ovo: ovo
                    ? {
                        id: ovo.id,
                        dragon_id: ovo.dragon_id,
                        nome: ovo.nome,
                        raridade: ovo.raridade,
                        status: ovo.status,
                        iniciado_em: ovo.started_at,
                        termina_em: ovo.finishes_at,
                        chocou_em: ovo.hatched_at,
                        pronto: Boolean(ovo.pronto),
                        restante_segundos: ovo.restante_segundos
                    }
                    : null
            };
        });

        return res.json({
            total: reproducoes.length,
            reproducoes
        });

    } catch (error) {
        console.error('Erro ao listar reproduções:', error);

        return res.status(500).json({
            mensagem: 'Erro interno ao listar reproduções.'
        });
    }
});

// ======================================
// LISTAR OVOS DO JOGADOR
// ======================================

router.get('/eggs', autenticar, (req, res) => {
    const playerId = req.usuario.id;

    try {
        const ovos = db.prepare(`
            SELECT
                e.id,
                e.breeding_id,
                e.status,
                e.started_at,
                e.finishes_at,
                e.hatched_at,
                CASE
                    WHEN e.status = 'incubating'
                    AND datetime('now') >= datetime(e.finishes_at)
                    THEN 1
                    ELSE 0
                END AS pronto,
                CASE
                    WHEN e.status = 'hatched' THEN 0
                    ELSE MAX(
                        0,
                        CAST(
                            strftime('%s', e.finishes_at)
                            - strftime('%s', 'now')
                            AS INTEGER
                        )
                    )
                END AS restante_segundos,
                d.id AS dragon_id,
                d.name AS nome,
                d.element AS elemento,
                d.rarity AS raridade
            FROM eggs e
            JOIN breeding_sessions bs ON bs.id = e.breeding_id
            JOIN dragons d ON d.id = e.dragon_id
            WHERE bs.player_id = ?
            ORDER BY e.id DESC
        `).all(playerId);

        const lista = ovos.map(ovo => ({
            id: ovo.id,
            breeding_id: ovo.breeding_id,
            status: ovo.status,
            pronto: Boolean(ovo.pronto),
            restante_segundos: ovo.restante_segundos,
            iniciado_em: ovo.started_at,
            termina_em: ovo.finishes_at,
            chocou_em: ovo.hatched_at,
            dragon: {
                id: ovo.dragon_id,
                nome: ovo.nome,
                elemento: ovo.elemento,
                raridade: ovo.raridade
            }
        }));

        return res.json({
            total: lista.length,
            ovos: lista
        });

    } catch (error) {
        console.error('Erro ao listar ovos:', error);

        return res.status(500).json({
            mensagem: 'Erro interno ao listar ovos.'
        });
    }
});

// ======================================
// LISTAR RECEITAS DE REPRODUÇÃO
// ======================================

router.get('/recipes', autenticar, (req, res) => {
    try {
        const receitas = db.prepare(`
            SELECT
                br.id,
                br.breeding_seconds,
                br.incubation_seconds,
                br.parent1_dragon_id,
                d1.name AS parent1_nome,
                d1.element AS parent1_elemento,
                br.parent2_dragon_id,
                d2.name AS parent2_nome,
                d2.element AS parent2_elemento
            FROM breeding_recipes br
            JOIN dragons d1 ON d1.id = br.parent1_dragon_id
            JOIN dragons d2 ON d2.id = br.parent2_dragon_id
            WHERE EXISTS (
                SELECT 1
                FROM breeding_recipe_results brr
                WHERE brr.recipe_id = br.id
                AND brr.enabled = 1
                AND brr.weight > 0
            )
            ORDER BY br.id ASC
        `).all();

        const buscarResultados = db.prepare(`
            SELECT
                brr.offspring_dragon_id AS dragon_id,
                d.name AS nome,
                d.rarity AS raridade,
                brr.weight AS peso
            FROM breeding_recipe_results brr
            JOIN dragons d ON d.id = brr.offspring_dragon_id
            WHERE brr.recipe_id = ?
            AND brr.enabled = 1
            AND brr.weight > 0
            ORDER BY brr.weight DESC, brr.id ASC
        `);

        const lista = receitas.map(receita => ({
            id: receita.id,
            reproducao_segundos: receita.breeding_seconds,
            incubacao_segundos: receita.incubation_seconds,
            pais: [
                {
                    dragon_id: receita.parent1_dragon_id,
                    nome: receita.parent1_nome,
                    elemento: receita.parent1_elemento
                },
                {
                    dragon_id: receita.parent2_dragon_id,
                    nome: receita.parent2_nome,
                    elemento: receita.parent2_elemento
                }
            ],
            resultados: buscarResultados.all(receita.id)
        }));

        return res.json({
            total: lista.length,
            receitas: lista
        });

    } catch (error) {
        console.error('Erro ao listar receitas:', error);

        return res.status(500).json({
            mensagem: 'Erro interno ao listar receitas.'
        });
    }
});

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
// CANCELAR REPRODUÇÃO
// ======================================

router.post('/:breedingId/cancel', autenticar, (req, res) => {
    const breedingId = Number(req.params.breedingId);
    const playerId = req.usuario.id;

    if (!Number.isSafeInteger(breedingId) || breedingId <= 0) {
        return res.status(400).json({
            mensagem: 'ID de reprodução inválido.'
        });
    }

    try {
        db.exec('BEGIN IMMEDIATE');

        try {
            const sessao = db.prepare(`
                SELECT id, status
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

            const resultado = db.prepare(`
                UPDATE breeding_sessions
                SET status = 'cancelled'
                WHERE id = ?
                AND player_id = ?
                AND status = 'breeding'
            `).run(breedingId, playerId);

            if (resultado.changes !== 1) {
                db.exec('ROLLBACK');

                return res.status(409).json({
                    mensagem: 'Não foi possível cancelar a reprodução.'
                });
            }

            db.exec('COMMIT');

            return res.json({
                mensagem: 'Reprodução cancelada.',
                reproducao: {
                    id: breedingId,
                    status: 'cancelled'
                }
            });

        } catch (error) {
            db.exec('ROLLBACK');
            throw error;
        }

    } catch (error) {
        console.error('Erro ao cancelar reprodução:', error);

        return res.status(500).json({
            mensagem: 'Erro interno ao cancelar reprodução.'
        });
    }
});

// ======================================
// CHOCAR OVO
// ======================================

router.post('/eggs/:eggId/hatch', autenticar, (req, res) => {
    const eggId = Number(req.params.eggId);
    const playerId = req.usuario.id;

    if (!Number.isSafeInteger(eggId) || eggId <= 0) {
        return res.status(400).json({
            mensagem: 'ID de ovo inválido.'
        });
    }

    try {
        db.exec('BEGIN IMMEDIATE');

        try {
            const ovo = db.prepare(`
                SELECT
                    e.id,
                    e.breeding_id,
                    e.dragon_id,
                    e.status,
                    e.finishes_at,
                    CASE
                        WHEN e.status = 'incubating'
                        AND datetime('now') >= datetime(e.finishes_at)
                        THEN 1
                        ELSE 0
                    END AS pronto
                FROM eggs e
                JOIN breeding_sessions bs ON bs.id = e.breeding_id
                WHERE e.id = ?
                AND bs.player_id = ?
            `).get(eggId, playerId);

            if (!ovo) {
                db.exec('ROLLBACK');

                return res.status(404).json({
                    mensagem: 'Ovo não encontrado.'
                });
            }

            if (ovo.status === 'hatched') {
                db.exec('ROLLBACK');

                return res.status(400).json({
                    mensagem: 'Esse ovo já foi chocado.'
                });
            }

            if (ovo.status !== 'incubating' || !ovo.pronto) {
                db.exec('ROLLBACK');

                return res.status(400).json({
                    mensagem: 'O ovo ainda não está pronto para chocar.',
                    termina_em: ovo.finishes_at
                });
            }

            const atualizacao = db.prepare(`
                UPDATE eggs
                SET
                    status = 'hatched',
                    hatched_at = CURRENT_TIMESTAMP
                WHERE id = ?
                AND status = 'incubating'
            `).run(eggId);

            if (atualizacao.changes !== 1) {
                db.exec('ROLLBACK');

                return res.status(409).json({
                    mensagem: 'Não foi possível chocar o ovo.'
                });
            }

            const novoDragao = db.prepare(`
                INSERT INTO player_dragons (
                    player_id,
                    dragon_id,
                    level,
                    experience
                )
                VALUES (?, ?, 1, 0)
            `).run(playerId, ovo.dragon_id);

            const ownershipId = Number(novoDragao.lastInsertRowid);

            const dragao = db.prepare(`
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
                WHERE pd.id = ?
            `).get(ownershipId);

            const ovoAtualizado = db.prepare(`
                SELECT hatched_at
                FROM eggs
                WHERE id = ?
            `).get(eggId);

            db.exec('COMMIT');

            return res.status(201).json({
                mensagem: 'Ovo chocado com sucesso!',
                ovo: {
                    id: ovo.id,
                    breeding_id: ovo.breeding_id,
                    status: 'hatched',
                    chocou_em: ovoAtualizado.hatched_at
                },
                dragon: dragao
            });

        } catch (error) {
            db.exec('ROLLBACK');
            throw error;
        }

    } catch (error) {
        console.error('Erro ao chocar ovo:', error);

        return res.status(500).json({
            mensagem: 'Erro interno ao chocar ovo.'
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

            const ovoCriado = db.prepare(`
                SELECT finishes_at
                FROM eggs
                WHERE id = ?
            `).get(Number(ovo.lastInsertRowid));

            db.exec('COMMIT');

            return res.json({
                mensagem: 'Reprodução concluída! Um ovo foi gerado.',
                ovo: {
                    id: Number(ovo.lastInsertRowid),
                    dragon_id: resultado.id,
                    nome: resultado.name,
                    raridade: resultado.rarity,
                    status: 'incubating',
                    incubacao_segundos: receitaFinal.incubation_seconds,
                    termina_em: ovoCriado.finishes_at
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
