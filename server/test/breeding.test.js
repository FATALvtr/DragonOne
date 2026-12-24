const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const REAL_DB_PATH = path.resolve(
    __dirname,
    '..',
    'data',
    'dragon-one.sqlite'
);

const tempDir = fs.mkdtempSync(
    path.join(os.tmpdir(), 'dragon-one-test-')
);
const testDbPath = path.join(tempDir, 'test.sqlite');

if (path.resolve(testDbPath) === REAL_DB_PATH) {
    throw new Error('Os testes não podem usar o banco real.');
}

process.env.DRAGON_ONE_DB_PATH = testDbPath;
process.env.JWT_SECRET = 'segredo-de-teste-dragon-one';

const app = require('../src/app');
const db = require('../src/database/database');
const seedBreedingRecipes = require('../src/database/seedBreedingRecipes');

assert.ok(
    fs.existsSync(testDbPath),
    'O banco temporário de teste deveria ter sido criado.'
);

const dragoesInfo = new Map(
    db.prepare(
        'SELECT id, name, element, rarity, description, base_power FROM dragons'
    ).all().map(dragao => [dragao.id, dragao])
);

function dragonId(nome) {
    const dragao = db.prepare(
        'SELECT id FROM dragons WHERE name = ?'
    ).get(nome);

    assert.ok(dragao, `O dragão "${nome}" deveria existir.`);

    return dragao.id;
}

let server;
let baseUrl;
let requestKeySequence = 0;
let alice;
let bob;
let bobDragonId;
let pais;

async function api(pathname, options = {}) {
    const { method = 'GET', token, body } = options;
    const headers = {};

    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }
    if (token && ['POST', 'PATCH', 'DELETE'].includes(method)) {
        headers['Idempotency-Key'] = `breeding-test-${++requestKeySequence}`;
    }

    const fetchOptions = { method, headers };

    if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
        fetchOptions.body = JSON.stringify(body);
    }

    const response = await fetch(`${baseUrl}${pathname}`, fetchOptions);
    const texto = await response.text();

    let data = null;

    if (texto) {
        try {
            data = JSON.parse(texto);
        } catch {
            data = texto;
        }
    }

    return { status: response.status, data };
}

async function registrarEEntrar(username) {
    const email = `${username}@teste.local`;

    const cadastro = await api('/api/auth/register', {
        method: 'POST',
        body: {
            username,
            email,
            senha: 'senhaSegura123'
        }
    });

    assert.equal(cadastro.status, 201);

    const login = await api('/api/auth/login', {
        method: 'POST',
        body: {
            email,
            senha: 'senhaSegura123'
        }
    });

    assert.equal(login.status, 200);

    return {
        id: login.data.jogador.id,
        token: login.data.token
    };
}

function iniciar(token, parent1Id, parent2Id) {
    return api('/api/breeding/start', {
        method: 'POST',
        token,
        body: { parent1Id, parent2Id }
    });
}

function encerrarTimerSessao(breedingId) {
    db.prepare(`
        UPDATE breeding_sessions
        SET finishes_at = datetime('now', '-1 second')
        WHERE id = ?
    `).run(breedingId);
}

function encerrarTimerOvo(eggId) {
    db.prepare(`
        UPDATE eggs
        SET finishes_at = datetime('now', '-1 second')
        WHERE id = ?
    `).run(eggId);
}

async function criarOvo() {
    const inicio = await iniciar(alice.token, pais.fogo, pais.agua);

    assert.equal(inicio.status, 201);

    const breedingId = inicio.data.reproducao.id;

    encerrarTimerSessao(breedingId);

    const conclusao = await api(`/api/breeding/${breedingId}/complete`, {
        method: 'POST',
        token: alice.token
    });

    assert.equal(conclusao.status, 200);

    return conclusao.data.ovo;
}

async function criarOvoPronto() {
    const ovo = await criarOvo();

    encerrarTimerOvo(ovo.id);

    return ovo;
}

function criarBancoMemoria({ comDragoes = true } = {}) {
    const mem = new DatabaseSync(':memory:');

    mem.exec(`
        CREATE TABLE dragons (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL UNIQUE,
            element TEXT NOT NULL,
            rarity TEXT NOT NULL
        );

        CREATE TABLE breeding_recipes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            parent1_dragon_id INTEGER NOT NULL,
            parent2_dragon_id INTEGER NOT NULL,
            offspring_dragon_id INTEGER NOT NULL,
            chance REAL NOT NULL DEFAULT 100
                CHECK (chance > 0 AND chance <= 100),
            breeding_seconds INTEGER NOT NULL DEFAULT 60
                CHECK (breeding_seconds > 0),
            incubation_seconds INTEGER NOT NULL DEFAULT 300
                CHECK (incubation_seconds > 0),
            CHECK (parent1_dragon_id != parent2_dragon_id),
            UNIQUE(parent1_dragon_id, parent2_dragon_id)
        );

        CREATE TABLE breeding_recipe_results (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            recipe_id INTEGER NOT NULL,
            offspring_dragon_id INTEGER NOT NULL,
            weight REAL NOT NULL DEFAULT 1
                CHECK (weight > 0),
            enabled INTEGER NOT NULL DEFAULT 1
                CHECK (enabled IN (0, 1)),
            UNIQUE(recipe_id, offspring_dragon_id)
        );
    `);

    if (comDragoes) {
        const inserir = mem.prepare(
            'INSERT INTO dragons (name, element, rarity) VALUES (?, ?, ?)'
        );

        inserir.run('Dragão Flamejante', 'Fogo', 'Comum');
        inserir.run('Dragão Aquático', 'Água', 'Comum');
        inserir.run('Dragão Terrestre', 'Terra', 'Comum');
        inserir.run('Dragão Elétrico', 'Elétrico', 'Raro');
    }

    return mem;
}

describe('seed de receitas de reprodução', () => {
    it('cria as seis receitas com resultados e é idempotente', () => {
        const mem = criarBancoMemoria();

        try {
            const primeiro = seedBreedingRecipes(mem);

            assert.deepEqual(primeiro, { created: 6, existing: 0 });

            const receitas = mem.prepare(`
                SELECT * FROM breeding_recipes ORDER BY id ASC
            `).all();

            assert.equal(receitas.length, 6);

            const totalResultados = mem.prepare(`
                SELECT COUNT(*) AS total FROM breeding_recipe_results
            `).get().total;

            assert.equal(totalResultados, 13);

            const buscarResultados = mem.prepare(`
                SELECT * FROM breeding_recipe_results
                WHERE recipe_id = ?
                ORDER BY id ASC
            `);

            for (const receita of receitas) {
                assert.ok(
                    receita.parent1_dragon_id < receita.parent2_dragon_id,
                    'Os pais devem ficar em ordem canônica.'
                );

                assert.equal(receita.breeding_seconds, 60);
                assert.equal(receita.incubation_seconds, 300);
                assert.equal(receita.chance, 100);

                const resultados = buscarResultados.all(receita.id);

                assert.ok(resultados.length >= 2);

                const primario = [...resultados].sort(
                    (a, b) => b.weight - a.weight
                )[0];

                assert.ok(primario);
                assert.equal(
                    primario.offspring_dragon_id,
                    receita.offspring_dragon_id
                );
            }

            const segundo = seedBreedingRecipes(mem);

            assert.deepEqual(segundo, { created: 0, existing: 6 });

            assert.equal(
                mem.prepare(
                    'SELECT COUNT(*) AS total FROM breeding_recipes'
                ).get().total,
                6
            );

            assert.equal(
                mem.prepare(
                    'SELECT COUNT(*) AS total FROM breeding_recipe_results'
                ).get().total,
                13
            );

        } finally {
            mem.close();
        }
    });

    it('não cria receitas quando os dragões base não existem', () => {
        const mem = criarBancoMemoria({ comDragoes: false });

        try {
            assert.deepEqual(
                seedBreedingRecipes(mem),
                { created: 0, existing: 0 }
            );

            assert.equal(
                mem.prepare(
                    'SELECT COUNT(*) AS total FROM breeding_recipes'
                ).get().total,
                0
            );

        } finally {
            mem.close();
        }
    });

    it('respeita receita existente mesmo com a ordem dos pais invertida', () => {
        const mem = criarBancoMemoria();

        try {
            mem.prepare(`
                INSERT INTO breeding_recipes (
                    parent1_dragon_id,
                    parent2_dragon_id,
                    offspring_dragon_id,
                    chance,
                    breeding_seconds,
                    incubation_seconds
                )
                VALUES (2, 1, 1, 100, 60, 300)
            `).run();

            assert.deepEqual(
                seedBreedingRecipes(mem),
                { created: 5, existing: 1 }
            );

            assert.equal(
                mem.prepare(
                    'SELECT COUNT(*) AS total FROM breeding_recipes'
                ).get().total,
                6
            );

            const totalResultados = mem.prepare(
                'SELECT COUNT(*) AS total FROM breeding_recipe_results'
            ).get().total;

            assert.equal(totalResultados, 10);

            const resultadosLegados = mem.prepare(`
                SELECT COUNT(*) AS total
                FROM breeding_recipe_results
                WHERE recipe_id = (
                    SELECT id FROM breeding_recipes
                    WHERE parent1_dragon_id = 2
                    AND parent2_dragon_id = 1
                )
            `).get().total;

            assert.equal(resultadosLegados, 0);

        } finally {
            mem.close();
        }
    });
});

describe('API de reprodução e incubação', () => {
    before(async () => {
        await new Promise(resolve => {
            server = app.listen(0, '127.0.0.1', resolve);
        });

        const { port } = server.address();

        baseUrl = `http://127.0.0.1:${port}`;

        alice = await registrarEEntrar('alice');
        bob = await registrarEEntrar('bob');

        const dragaoBob = db.prepare(`
            SELECT id FROM player_dragons
            WHERE player_id = ?
            ORDER BY id ASC
            LIMIT 1
        `).get(bob.id);

        bobDragonId = dragaoBob.id;
    });

    after(async () => {
        if (server) {
            await new Promise(resolve => server.close(resolve));
        }

        try {
            db.close();
        } catch {}

        fs.rmSync(tempDir, { recursive: true, force: true });
    });

    beforeEach(() => {
        db.exec('DELETE FROM eggs');
        db.exec('DELETE FROM breeding_sessions');
        db.prepare(
            'DELETE FROM player_dragons WHERE player_id = ?'
        ).run(alice.id);

        const inserir = db.prepare(`
            INSERT INTO player_dragons (player_id, dragon_id, level, experience)
            VALUES (?, ?, ?, 0)
        `);

        pais = {
            fogo: Number(inserir.run(
                alice.id,
                dragonId('Dragão Flamejante'),
                4
            ).lastInsertRowid),
            fogo2: Number(inserir.run(
                alice.id,
                dragonId('Dragão Flamejante'),
                4
            ).lastInsertRowid),
            agua: Number(inserir.run(
                alice.id,
                dragonId('Dragão Aquático'),
                4
            ).lastInsertRowid),
            terra: Number(inserir.run(
                alice.id,
                dragonId('Dragão Terrestre'),
                4
            ).lastInsertRowid),
            eletrico: Number(inserir.run(
                alice.id,
                dragonId('Dragão Elétrico'),
                4
            ).lastInsertRowid),
            fogoNivel1: Number(inserir.run(
                alice.id,
                dragonId('Dragão Flamejante'),
                1
            ).lastInsertRowid)
        };
    });

    it('exige autenticação em todos os endpoints de reprodução', async () => {
        for (const [method, pathname, body] of [
            ['GET', '/api/breeding', undefined],
            ['GET', '/api/breeding/eggs', undefined],
            ['GET', '/api/breeding/recipes', undefined],
            ['POST', '/api/breeding/start', {}],
            ['POST', '/api/breeding/1/cancel', undefined],
            ['POST', '/api/breeding/eggs/1/hatch', undefined]
        ]) {
            const resposta = await api(pathname, { method, body });

            assert.equal(resposta.status, 401, `${method} ${pathname}`);
            assert.equal(
                resposta.data.mensagem,
                'Autenticação necessária.'
            );
        }
    });

    it('lista as receitas cadastradas com pais e resultados', async () => {
        const resposta = await api('/api/breeding/recipes', {
            token: alice.token
        });

        assert.equal(resposta.status, 200);
        assert.equal(resposta.data.total, 6);
        assert.equal(resposta.data.receitas.length, 6);

        const combinacoes = resposta.data.receitas
            .map(receita => receita.pais.map(pai => pai.nome).sort().join(' + '))
            .sort();

        assert.deepEqual(combinacoes, [
            'Dragão Aquático + Dragão Elétrico',
            'Dragão Aquático + Dragão Flamejante',
            'Dragão Aquático + Dragão Terrestre',
            'Dragão Elétrico + Dragão Flamejante',
            'Dragão Elétrico + Dragão Terrestre',
            'Dragão Flamejante + Dragão Terrestre'
        ]);

        for (const receita of resposta.data.receitas) {
            assert.equal(receita.reproducao_segundos, 60);
            assert.equal(receita.incubacao_segundos, 300);
            assert.equal(receita.pais.length, 2);
            assert.ok(receita.resultados.length >= 2);

            for (const pai of receita.pais) {
                assert.equal(typeof pai.dragon_id, 'number');
                assert.equal(typeof pai.elemento, 'string');
            }

            for (let i = 1; i < receita.resultados.length; i += 1) {
                assert.ok(
                    receita.resultados[i - 1].peso >=
                    receita.resultados[i].peso,
                    'Os resultados devem vir em ordem decrescente de peso.'
                );
            }
        }

        const fogoAgua = resposta.data.receitas.find(receita =>
            receita.pais.some(pai => pai.nome === 'Dragão Flamejante') &&
            receita.pais.some(pai => pai.nome === 'Dragão Aquático')
        );

        assert.ok(fogoAgua);
        assert.deepEqual(
            fogoAgua.pais.map(pai => pai.elemento).sort(),
            ['Fogo', 'Água'].sort()
        );
        assert.deepEqual(
            fogoAgua.resultados.map(item => [item.nome, item.peso]),
            [
                ['Dragão Elétrico', 60],
                ['Dragão Aquático', 25],
                ['Dragão Flamejante', 15]
            ]
        );
        assert.equal(fogoAgua.resultados[0].raridade, 'Raro');
    });

    it('retorna listas vazias para um jogador sem reproduções', async () => {
        const reproducoes = await api('/api/breeding', {
            token: alice.token
        });

        assert.equal(reproducoes.status, 200);
        assert.deepEqual(reproducoes.data, {
            total: 0,
            reproducoes: []
        });

        const ovos = await api('/api/breeding/eggs', {
            token: alice.token
        });

        assert.equal(ovos.status, 200);
        assert.deepEqual(ovos.data, {
            total: 0,
            ovos: []
        });
    });

    it('valida os dados e as regras de início de reprodução', async () => {
        const casosInvalidos = [
            [{ parent1Id: '1', parent2Id: pais.agua }, 400,
                'Informe os IDs válidos dos dois dragões.'],
            [{ parent1Id: 0, parent2Id: pais.agua }, 400,
                'Informe os IDs válidos dos dois dragões.'],
            [{ parent1Id: pais.fogo, parent2Id: 1.5 }, 400,
                'Informe os IDs válidos dos dois dragões.'],
            [{ parent1Id: pais.fogo, parent2Id: pais.fogo }, 400,
                'Escolha dois dragões diferentes.'],
            [{ parent1Id: pais.fogo, parent2Id: 999999 }, 404,
                'Um ou ambos os dragões não foram encontrados.'],
            [{ parent1Id: pais.fogoNivel1, parent2Id: pais.agua }, 400,
                'Os dois dragões precisam estar no nível 4 ou superior.'],
            [{ parent1Id: pais.fogo, parent2Id: pais.fogo2 }, 400,
                'Não existe uma receita cadastrada para essa combinação.']
        ];

        for (const [body, statusEsperado, mensagem] of casosInvalidos) {
            const resposta = await api('/api/breeding/start', {
                method: 'POST',
                token: alice.token,
                body
            });

            assert.equal(resposta.status, statusEsperado, mensagem);
            assert.equal(resposta.data.mensagem, mensagem);
        }

        const apenasDoBob = await api('/api/breeding/start', {
            method: 'POST',
            token: bob.token,
            body: { parent1Id: bobDragonId, parent2Id: pais.agua }
        });

        assert.equal(apenasDoBob.status, 404);

        const lista = await api('/api/breeding', { token: alice.token });

        assert.equal(lista.data.total, 0);
    });

    it('inicia a reprodução, bloqueia pais ocupados e libera ao cancelar', async () => {
        const inicio = await iniciar(alice.token, pais.fogo, pais.agua);

        assert.equal(inicio.status, 201);
        assert.equal(
            inicio.data.mensagem,
            'Reprodução iniciada com sucesso!'
        );
        assert.equal(inicio.data.reproducao.status, 'breeding');
        assert.equal(inicio.data.reproducao.duracao_segundos, 60);
        assert.ok(Number.isSafeInteger(inicio.data.reproducao.id));
        assert.match(
            inicio.data.reproducao.termina_em,
            /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/
        );
        assert.deepEqual(
            inicio.data.pais.map(pai => [pai.nome, pai.nivel]),
            [
                ['Dragão Flamejante', 4],
                ['Dragão Aquático', 4]
            ]
        );

        const breedingId = inicio.data.reproducao.id;
        assert.equal(db.prepare('SELECT world_id FROM breeding_sessions WHERE id=?').get(breedingId).world_id,
            db.prepare("SELECT id FROM worlds WHERE world_key='normal'").get().id);

        const lista = await api('/api/breeding', { token: alice.token });

        assert.equal(lista.status, 200);
        assert.equal(lista.data.total, 1);

        const reproducao = lista.data.reproducoes[0];

        assert.equal(reproducao.id, breedingId);
        assert.equal(reproducao.status, 'breeding');
        assert.equal(reproducao.pronta, false);
        assert.equal(reproducao.resultado_forcado, false);
        assert.equal(reproducao.termina_em, inicio.data.reproducao.termina_em);
        assert.equal(reproducao.concluida_em, null);
        assert.equal(reproducao.ovo, null);
        assert.equal(typeof reproducao.iniciada_em, 'string');
        assert.deepEqual(
            reproducao.pais.map(pai => pai.ownership_id),
            [pais.fogo, pais.agua]
        );

        for (const pai of reproducao.pais) {
            assert.equal(typeof pai.dragon_id, 'number');
            assert.equal(typeof pai.nome, 'string');
            assert.equal(typeof pai.elemento, 'string');
            assert.equal(pai.nivel, 4);
        }

        for (const [p1, p2] of [
            [pais.fogo, pais.terra],
            [pais.agua, pais.terra],
            [pais.agua, pais.fogo]
        ]) {
            const conflito = await iniciar(alice.token, p1, p2);

            assert.equal(conflito.status, 409);
            assert.equal(
                conflito.data.mensagem,
                'Um dos dragões já está em reprodução.'
            );
        }

        const doBob = await iniciar(bob.token, pais.fogo, pais.agua);

        assert.equal(doBob.status, 404);

        const bobLista = await api('/api/breeding', { token: bob.token });

        assert.equal(bobLista.data.total, 0);

        const bobOvos = await api('/api/breeding/eggs', { token: bob.token });

        assert.equal(bobOvos.data.total, 0);

        const cancelarDoBob = await api(
            `/api/breeding/${breedingId}/cancel`,
            { method: 'POST', token: bob.token }
        );

        assert.equal(cancelarDoBob.status, 404);
        assert.equal(
            cancelarDoBob.data.mensagem,
            'Reprodução não encontrada.'
        );

        for (const idInvalido of ['abc', '0', '-1', '1.5']) {
            const invalido = await api(
                `/api/breeding/${idInvalido}/cancel`,
                { method: 'POST', token: alice.token }
            );

            assert.equal(invalido.status, 400);
            assert.equal(
                invalido.data.mensagem,
                'ID de reprodução inválido.'
            );
        }

        const inexistente = await api('/api/breeding/999999/cancel', {
            method: 'POST',
            token: alice.token
        });

        assert.equal(inexistente.status, 404);
        assert.equal(
            inexistente.data.mensagem,
            'Reprodução não encontrada.'
        );

        const cancelamento = await api(
            `/api/breeding/${breedingId}/cancel`,
            { method: 'POST', token: alice.token }
        );

        assert.equal(cancelamento.status, 200);
        assert.deepEqual(cancelamento.data, {
            mensagem: 'Reprodução cancelada.',
            reproducao: {
                id: breedingId,
                status: 'cancelled'
            }
        });

        const aposCancelar = await api('/api/breeding', {
            token: alice.token
        });

        assert.equal(aposCancelar.data.total, 1);
        assert.equal(aposCancelar.data.reproducoes[0].status, 'cancelled');
        assert.equal(aposCancelar.data.reproducoes[0].pronta, false);
        assert.equal(aposCancelar.data.reproducoes[0].ovo, null);

        const cancelarNovamente = await api(
            `/api/breeding/${breedingId}/cancel`,
            { method: 'POST', token: alice.token }
        );

        assert.equal(cancelarNovamente.status, 400);
        assert.equal(
            cancelarNovamente.data.mensagem,
            'Essa reprodução já foi finalizada ou cancelada.'
        );

        const completarCancelada = await api(
            `/api/breeding/${breedingId}/complete`,
            { method: 'POST', token: alice.token }
        );

        assert.equal(completarCancelada.status, 400);
        assert.equal(
            completarCancelada.data.mensagem,
            'Essa reprodução já foi finalizada ou cancelada.'
        );

        const novoInicio = await iniciar(alice.token, pais.fogo, pais.agua);

        assert.equal(novoInicio.status, 201);
    });

    it('permite cancelar mesmo após o tempo de reprodução terminar', async () => {
        const inicio = await iniciar(alice.token, pais.fogo, pais.agua);

        assert.equal(inicio.status, 201);

        const breedingId = inicio.data.reproducao.id;

        encerrarTimerSessao(breedingId);

        const lista = await api('/api/breeding', { token: alice.token });

        assert.equal(lista.data.reproducoes[0].pronta, true);
        assert.equal(lista.data.reproducoes[0].status, 'breeding');

        const cancelamento = await api(
            `/api/breeding/${breedingId}/cancel`,
            { method: 'POST', token: alice.token }
        );

        assert.equal(cancelamento.status, 200);

        const aposCancelar = await api('/api/breeding', {
            token: alice.token
        });

        assert.equal(aposCancelar.data.reproducoes[0].status, 'cancelled');
        assert.equal(aposCancelar.data.reproducoes[0].pronta, false);

        const ovos = await api('/api/breeding/eggs', { token: alice.token });

        assert.equal(ovos.data.total, 0);

        const novoInicio = await iniciar(alice.token, pais.fogo, pais.agua);

        assert.equal(novoInicio.status, 201);
    });

    it('conclui a reprodução, gera o ovo e bloqueia o resultado', async () => {
        const inicio = await iniciar(alice.token, pais.fogo, pais.agua);

        assert.equal(inicio.status, 201);

        const breedingId = inicio.data.reproducao.id;

        const antesDoTempo = await api(
            `/api/breeding/${breedingId}/complete`,
            { method: 'POST', token: alice.token }
        );

        assert.equal(antesDoTempo.status, 400);
        assert.equal(
            antesDoTempo.data.mensagem,
            'A reprodução ainda não terminou.'
        );
        assert.equal(
            antesDoTempo.data.termina_em,
            inicio.data.reproducao.termina_em
        );

        encerrarTimerSessao(breedingId);

        const listaPronta = await api('/api/breeding', {
            token: alice.token
        });

        assert.equal(listaPronta.data.reproducoes[0].pronta, true);
        assert.equal(listaPronta.data.reproducoes[0].ovo, null);

        const conclusao = await api(
            `/api/breeding/${breedingId}/complete`,
            { method: 'POST', token: alice.token }
        );

        assert.equal(conclusao.status, 200);
        assert.equal(
            conclusao.data.mensagem,
            'Reprodução concluída! Um ovo foi gerado.'
        );

        const ovo = conclusao.data.ovo;
        assert.equal(db.prepare('SELECT world_id FROM eggs WHERE id=?').get(ovo.id).world_id,
            db.prepare("SELECT id FROM worlds WHERE world_key='normal'").get().id);
        const dragaoOvo = dragoesInfo.get(ovo.dragon_id);

        assert.ok(Number.isSafeInteger(ovo.id));
        assert.ok(dragaoOvo);
        assert.equal(ovo.nome, dragaoOvo.name);
        assert.equal(ovo.raridade, dragaoOvo.rarity);
        assert.equal(ovo.status, 'incubating');
        assert.equal(ovo.incubacao_segundos, 300);
        assert.match(
            ovo.termina_em,
            /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/
        );
        assert.notEqual(ovo.termina_em, inicio.data.reproducao.termina_em);

        assert.ok(
            [
                'Dragão Elétrico',
                'Dragão Aquático',
                'Dragão Flamejante'
            ].includes(ovo.nome)
        );

        const ovoBanco = db.prepare(
            'SELECT * FROM eggs WHERE id = ?'
        ).get(ovo.id);

        assert.ok(ovoBanco);
        assert.equal(ovoBanco.breeding_id, breedingId);
        assert.equal(ovoBanco.dragon_id, ovo.dragon_id);
        assert.equal(ovoBanco.status, 'incubating');
        assert.equal(ovoBanco.finishes_at, ovo.termina_em);
        assert.equal(ovoBanco.hatched_at, null);

        const sessaoBanco = db.prepare(
            'SELECT * FROM breeding_sessions WHERE id = ?'
        ).get(breedingId);

        assert.equal(sessaoBanco.status, 'completed');
        assert.equal(sessaoBanco.selected_offspring_dragon_id, ovo.dragon_id);
        assert.ok(sessaoBanco.result_locked_at);

        const lista = await api('/api/breeding', { token: alice.token });

        assert.equal(lista.data.total, 1);

        const reproducao = lista.data.reproducoes[0];

        assert.equal(reproducao.status, 'completed');
        assert.equal(reproducao.pronta, false);
        assert.equal(reproducao.resultado_forcado, false);
        assert.ok(reproducao.concluida_em);
        assert.ok(reproducao.ovo);
        assert.equal(reproducao.ovo.id, ovo.id);
        assert.equal(reproducao.ovo.dragon_id, ovo.dragon_id);
        assert.equal(reproducao.ovo.nome, ovo.nome);
        assert.equal(reproducao.ovo.raridade, ovo.raridade);
        assert.equal(reproducao.ovo.status, 'incubating');
        assert.equal(reproducao.ovo.termina_em, ovo.termina_em);
        assert.equal(reproducao.ovo.chocou_em, null);
        assert.equal(reproducao.ovo.pronto, false);
        assert.ok(reproducao.ovo.restante_segundos >= 1);
        assert.ok(reproducao.ovo.restante_segundos <= 300);

        const concluirNovamente = await api(
            `/api/breeding/${breedingId}/complete`,
            { method: 'POST', token: alice.token }
        );

        assert.equal(concluirNovamente.status, 400);
        assert.equal(
            concluirNovamente.data.mensagem,
            'Essa reprodução já foi finalizada ou cancelada.'
        );

        assert.equal(
            db.prepare('SELECT COUNT(*) AS total FROM eggs').get().total,
            1
        );

        const cancelarConcluida = await api(
            `/api/breeding/${breedingId}/cancel`,
            { method: 'POST', token: alice.token }
        );

        assert.equal(cancelarConcluida.status, 400);
        assert.equal(
            cancelarConcluida.data.mensagem,
            'Essa reprodução já foi finalizada ou cancelada.'
        );

        const novoInicio = await iniciar(alice.token, pais.fogo, pais.agua);

        assert.equal(novoInicio.status, 201);
    });

    it('choca o ovo somente após o tempo de incubação', async () => {
        for (const idInvalido of ['abc', '0', '-1', '1.5']) {
            const invalido = await api(
                `/api/breeding/eggs/${idInvalido}/hatch`,
                { method: 'POST', token: alice.token }
            );

            assert.equal(invalido.status, 400);
            assert.equal(invalido.data.mensagem, 'ID de ovo inválido.');
        }

        const inexistente = await api('/api/breeding/eggs/999999/hatch', {
            method: 'POST',
            token: alice.token
        });

        assert.equal(inexistente.status, 404);
        assert.equal(inexistente.data.mensagem, 'Ovo não encontrado.');

        const ovo = await criarOvo();
        const dragaoOvo = dragoesInfo.get(ovo.dragon_id);

        const doBob = await api(`/api/breeding/eggs/${ovo.id}/hatch`, {
            method: 'POST',
            token: bob.token
        });

        assert.equal(doBob.status, 404);
        assert.equal(doBob.data.mensagem, 'Ovo não encontrado.');

        const antesDoTempo = await api(
            `/api/breeding/eggs/${ovo.id}/hatch`,
            { method: 'POST', token: alice.token }
        );

        assert.equal(antesDoTempo.status, 400);
        assert.equal(
            antesDoTempo.data.mensagem,
            'O ovo ainda não está pronto para chocar.'
        );
        assert.equal(antesDoTempo.data.termina_em, ovo.termina_em);

        const ovos = await api('/api/breeding/eggs', { token: alice.token });

        assert.equal(ovos.status, 200);
        assert.equal(ovos.data.total, 1);

        const itemOvo = ovos.data.ovos[0];

        assert.equal(itemOvo.id, ovo.id);
        assert.equal(itemOvo.status, 'incubating');
        assert.equal(itemOvo.pronto, false);
        assert.ok(itemOvo.restante_segundos >= 1);
        assert.ok(itemOvo.restante_segundos <= 300);
        assert.equal(itemOvo.termina_em, ovo.termina_em);
        assert.equal(itemOvo.chocou_em, null);
        assert.equal(typeof itemOvo.iniciado_em, 'string');
        assert.deepEqual(itemOvo.dragon, {
            id: dragaoOvo.id,
            nome: dragaoOvo.name,
            elemento: dragaoOvo.element,
            raridade: dragaoOvo.rarity
        });

        const bobOvos = await api('/api/breeding/eggs', { token: bob.token });

        assert.equal(bobOvos.data.total, 0);

        const colecaoAntes = await api('/api/players/my-dragons', {
            token: alice.token
        });

        assert.equal(colecaoAntes.data.total, 6);

        encerrarTimerOvo(ovo.id);

        const ovosProntos = await api('/api/breeding/eggs', {
            token: alice.token
        });

        assert.equal(ovosProntos.data.ovos[0].pronto, true);
        assert.equal(ovosProntos.data.ovos[0].restante_segundos, 0);

        const chocagem = await api(`/api/breeding/eggs/${ovo.id}/hatch`, {
            method: 'POST',
            token: alice.token
        });

        assert.equal(chocagem.status, 201);
        assert.equal(
            chocagem.data.mensagem,
            'Ovo chocado com sucesso!'
        );
        assert.equal(chocagem.data.ovo.id, ovo.id);
        assert.ok(Number.isSafeInteger(chocagem.data.ovo.breeding_id));
        assert.equal(chocagem.data.ovo.status, 'hatched');
        assert.ok(chocagem.data.ovo.chocou_em);

        const dragao = chocagem.data.dragon;

        assert.ok(Number.isSafeInteger(dragao.ownership_id));
        assert.equal(dragao.dragon_id, dragaoOvo.id);
        assert.equal(dragao.name, dragaoOvo.name);
        assert.equal(dragao.primary_element, dragaoOvo.element);
        assert.equal(dragao.elements, dragaoOvo.element);
        assert.equal(dragao.rarity, dragaoOvo.rarity);
        assert.equal(db.prepare('SELECT world_id FROM player_dragons WHERE id=?').get(dragao.ownership_id).world_id,
            db.prepare("SELECT id FROM worlds WHERE world_key='normal'").get().id);
        assert.equal(dragao.description, dragaoOvo.description);
        assert.equal(dragao.base_power, dragaoOvo.base_power);
        assert.equal(dragao.level, 1);
        assert.equal(dragao.experience, 0);
        assert.equal(typeof dragao.obtained_at, 'string');
        assert.equal(dragao.habitat_id, null);

        const registroBanco = db.prepare(`
            SELECT * FROM player_dragons WHERE id = ?
        `).get(dragao.ownership_id);

        assert.equal(registroBanco.player_id, alice.id);
        assert.equal(registroBanco.dragon_id, dragaoOvo.id);
        assert.equal(registroBanco.level, 1);
        assert.equal(registroBanco.experience, 0);
        assert.equal(registroBanco.habitat_id, null);

        const ovoFinal = db.prepare(
            'SELECT * FROM eggs WHERE id = ?'
        ).get(ovo.id);

        assert.equal(ovoFinal.status, 'hatched');
        assert.equal(ovoFinal.breeding_id, chocagem.data.ovo.breeding_id);
        assert.equal(ovoFinal.hatched_at, chocagem.data.ovo.chocou_em);

        const colecaoDepois = await api('/api/players/my-dragons', {
            token: alice.token
        });

        assert.equal(colecaoDepois.data.total, 7);

        const novoNaColecao = colecaoDepois.data.dragons.find(
            item => item.ownership_id === dragao.ownership_id
        );

        assert.ok(novoNaColecao);
        assert.equal(novoNaColecao.dragon_id, dragaoOvo.id);
        assert.equal(novoNaColecao.primary_element, dragaoOvo.element);
        assert.equal(novoNaColecao.level, 1);
        assert.equal(novoNaColecao.experience, 0);

        const lista = await api('/api/breeding', { token: alice.token });
        const reproducao = lista.data.reproducoes[0];

        assert.equal(reproducao.ovo.status, 'hatched');
        assert.equal(reproducao.ovo.pronto, false);
        assert.equal(reproducao.ovo.restante_segundos, 0);
        assert.equal(
            reproducao.ovo.chocou_em,
            chocagem.data.ovo.chocou_em
        );

        const ovosFinais = await api('/api/breeding/eggs', {
            token: alice.token
        });

        assert.equal(ovosFinais.data.ovos[0].status, 'hatched');
        assert.equal(ovosFinais.data.ovos[0].pronto, false);
        assert.equal(ovosFinais.data.ovos[0].restante_segundos, 0);

        const chocarNovamente = await api(
            `/api/breeding/eggs/${ovo.id}/hatch`,
            { method: 'POST', token: alice.token }
        );

        assert.equal(chocarNovamente.status, 400);
        assert.equal(
            chocarNovamente.data.mensagem,
            'Esse ovo já foi chocado.'
        );

        const colecaoFinal = await api('/api/players/my-dragons', {
            token: alice.token
        });

        assert.equal(colecaoFinal.data.total, 7);
    });

    it('respeita o resultado forçado pelo administrador', async () => {
        const inicio = await iniciar(alice.token, pais.fogo, pais.agua);

        assert.equal(inicio.status, 201);

        const breedingId = inicio.data.reproducao.id;
        const eletricoId = dragonId('Dragão Elétrico');

        db.prepare(`
            UPDATE breeding_sessions
            SET
                selected_offspring_dragon_id = ?,
                result_mode = 'admin_forced',
                finishes_at = datetime('now', '-1 second')
            WHERE id = ?
        `).run(eletricoId, breedingId);

        const conclusao = await api(
            `/api/breeding/${breedingId}/complete`,
            { method: 'POST', token: alice.token }
        );

        assert.equal(conclusao.status, 200);
        assert.equal(conclusao.data.ovo.dragon_id, eletricoId);
        assert.equal(conclusao.data.ovo.nome, 'Dragão Elétrico');

        const lista = await api('/api/breeding', { token: alice.token });

        assert.equal(lista.data.total, 1);
        assert.equal(lista.data.reproducoes[0].resultado_forcado, true);
        assert.equal(
            lista.data.reproducoes[0].ovo.dragon_id,
            eletricoId
        );

        const automatico = await iniciar(alice.token, pais.fogo, pais.agua);

        assert.equal(automatico.status, 201);

        const outraSessao = automatico.data.reproducao.id;

        encerrarTimerSessao(outraSessao);

        const conclusaoAutomatica = await api(
            `/api/breeding/${outraSessao}/complete`,
            { method: 'POST', token: alice.token }
        );

        assert.equal(conclusaoAutomatica.status, 200);

        const listaFinal = await api('/api/breeding', { token: alice.token });
        const sessaoAutomatica = listaFinal.data.reproducoes.find(
            item => item.id === outraSessao
        );

        assert.ok(sessaoAutomatica);
        assert.equal(sessaoAutomatica.resultado_forcado, false);
    });

    it('mantém as rotas públicas e de saúde do aplicativo', async () => {
        const raiz = await api('/');

        assert.equal(raiz.status, 200);
        assert.equal(raiz.data.projeto, 'Dragon One');
        assert.equal(raiz.data.status, 'online');

        const saude = await api('/api/health');

        assert.equal(saude.status, 200);
        assert.equal(saude.data.status, 'online');
        assert.equal(saude.data.database, 'connected');
        assert.equal(saude.data.dragons, 4);

        const dragoes = await api('/api/dragons');

        assert.equal(dragoes.status, 200);
        assert.equal(dragoes.data.total, 4);
        assert.deepEqual(
            dragoes.data.dragons.map(dragao => dragao.name),
            [
                'Dragão Flamejante',
                'Dragão Aquático',
                'Dragão Terrestre',
                'Dragão Elétrico'
            ]
        );
    });
});
