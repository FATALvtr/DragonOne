const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const REAL_DB_PATH = path.resolve(
    __dirname,
    '..',
    'data',
    'dragon-one.sqlite'
);

const tempDir = fs.mkdtempSync(
    path.join(os.tmpdir(), 'dragon-one-habitat-test-')
);
const testDbPath = path.join(tempDir, 'test.sqlite');

if (path.resolve(testDbPath) === REAL_DB_PATH) {
    throw new Error('Os testes não podem usar o banco real.');
}

process.env.DRAGON_ONE_DB_PATH = testDbPath;
process.env.JWT_SECRET = 'segredo-de-teste-dragon-one';

const app = require('../src/app');
const db = require('../src/database/database');

assert.ok(
    fs.existsSync(testDbPath),
    'O banco temporário de teste deveria ter sido criado.'
);

let server;
let baseUrl;
let requestKeySequence = 0;
let alice;
let bob;

async function api(pathname, options = {}) {
    const { method = 'GET', token, body } = options;
    const headers = {};

    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }
    if (token && ['POST', 'PATCH', 'DELETE'].includes(method)) {
        headers['Idempotency-Key'] = `player-test-${++requestKeySequence}`;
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

async function listarDragoes(token) {
    return api('/api/players/my-dragons', { token });
}

async function buscarHabitatPorElemento(token, elemento) {
    const resposta = await api('/api/players/island', { token });

    assert.equal(resposta.status, 200);

    const habitat = resposta.data.habitats.find(
        item => item.element === elemento
    );

    assert.ok(habitat, `O habitat de ${elemento} deveria existir.`);

    return habitat;
}

describe('GET /api/players/my-dragons com habitat_id', () => {
    before(async () => {
        await new Promise(resolve => {
            server = app.listen(0, '127.0.0.1', resolve);
        });

        const { port } = server.address();

        baseUrl = `http://127.0.0.1:${port}`;

        alice = await registrarEEntrar('alice');
        bob = await registrarEEntrar('bob');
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

    it('exige autenticação', async () => {
        const resposta = await api('/api/players/my-dragons');

        assert.equal(resposta.status, 401);
        assert.equal(resposta.data.mensagem, 'Autenticação necessária.');
    });

    it('retorna habitat_id nulo quando o dragão não está em um habitat', async () => {
        const resposta = await listarDragoes(alice.token);

        assert.equal(resposta.status, 200);
        assert.equal(resposta.data.total, 1);

        const [dragao] = resposta.data.dragons;

        assert.equal(dragao.name, 'Dragão Flamejante');
        assert.equal(dragao.primary_element, 'Fogo');
        assert.equal(dragao.elements, 'Fogo');
        assert.equal(dragao.habitat_id, null);
        assert.ok(Object.hasOwn(dragao, 'habitat_id'));
    });

    it('reflete o habitat ao posicionar, mover e remover o dragão', async () => {
        const [inicial] = (await listarDragoes(alice.token)).data.dragons;
        const habitatFogo = await buscarHabitatPorElemento(
            alice.token,
            'Fogo'
        );

        const posicionar = await api(
            `/api/players/my-dragons/${inicial.ownership_id}/habitat`,
            {
                method: 'PATCH',
                token: alice.token,
                body: { habitatId: habitatFogo.id }
            }
        );

        assert.equal(posicionar.status, 200);
        assert.equal(posicionar.data.habitat, habitatFogo.name);

        let [dragao] = (await listarDragoes(alice.token)).data.dragons;

        assert.equal(dragao.habitat_id, habitatFogo.id);

        const retirar = await api(
            `/api/players/my-dragons/${inicial.ownership_id}/habitat`,
            {
                method: 'PATCH',
                token: alice.token,
                body: { habitatId: null }
            }
        );

        assert.equal(retirar.status, 200);
        assert.equal(retirar.data.habitat, null);

        [dragao] = (await listarDragoes(alice.token)).data.dragons;

        assert.equal(dragao.habitat_id, null);
    });

    it('mantém o habitat_id correto por dragão e por jogador', async () => {
        const [dragaoAlice] = (await listarDragoes(alice.token)).data.dragons;
        const [dragaoBob] = (await listarDragoes(bob.token)).data.dragons;
        const habitatFogoAlice = await buscarHabitatPorElemento(
            alice.token,
            'Fogo'
        );
        const habitatFogoBob = await buscarHabitatPorElemento(
            bob.token,
            'Fogo'
        );

        assert.notEqual(habitatFogoAlice.id, habitatFogoBob.id);

        const posicionarAlice = await api(
            `/api/players/my-dragons/${dragaoAlice.ownership_id}/habitat`,
            {
                method: 'PATCH',
                token: alice.token,
                body: { habitatId: habitatFogoAlice.id }
            }
        );

        assert.equal(posicionarAlice.status, 200);

        const posicionarBob = await api(
            `/api/players/my-dragons/${dragaoBob.ownership_id}/habitat`,
            {
                method: 'PATCH',
                token: bob.token,
                body: { habitatId: habitatFogoBob.id }
            }
        );

        assert.equal(posicionarBob.status, 200);

        const [aliceDepois] = (await listarDragoes(alice.token)).data.dragons;
        const [bobDepois] = (await listarDragoes(bob.token)).data.dragons;

        assert.equal(aliceDepois.habitat_id, habitatFogoAlice.id);
        assert.equal(bobDepois.habitat_id, habitatFogoBob.id);

        await api(
            `/api/players/my-dragons/${dragaoAlice.ownership_id}/habitat`,
            {
                method: 'PATCH',
                token: alice.token,
                body: { habitatId: null }
            }
        );

        const [aliceDepoisDeRemover] = (await listarDragoes(alice.token))
            .data.dragons;
        const [bobAposRemocaoAlice] = (await listarDragoes(bob.token))
            .data.dragons;

        assert.equal(aliceDepoisDeRemover.habitat_id, null);
        assert.equal(bobAposRemocaoAlice.habitat_id, habitatFogoBob.id);
    });
});
