import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ApiError,
  INVALID_RESPONSE_MESSAGE,
  NETWORK_ERROR_MESSAGE,
  getPayloadMessage,
  getRequestErrorMessage,
  isUnauthorizedError,
  requestJson,
} from '../src/lib/http.ts';
import { SessionStorageError } from '../src/lib/session-storage-error.ts';

function respond({ ok = true, status = 200, body = '', failText = false } = {}) {
  return {
    ok,
    status,
    async text() {
      if (failText) {
        throw new Error('stream quebrado');
      }
      return typeof body === 'string' ? body : JSON.stringify(body);
    },
  };
}

function createFetch(response) {
  const calls = [];

  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return response;
  };

  return { fetchImpl, calls };
}

test('GET envia headers padrão sem token e sem corpo', async () => {
  const { fetchImpl, calls } = createFetch(respond({ body: { ok: true } }));

  const result = await requestJson(fetchImpl, 'http://api.test/api/health');

  assert.deepEqual(result, { ok: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'http://api.test/api/health');
  assert.equal(calls[0].init.method, 'GET');
  assert.deepEqual(calls[0].init.headers, { Accept: 'application/json' });
  assert.equal(calls[0].init.body, undefined);
});

test('POST com corpo e token envia JSON e Authorization', async () => {
  const { fetchImpl, calls } = createFetch(respond({ body: { token: 'abc' } }));

  const result = await requestJson(fetchImpl, 'http://api.test/api/auth/login', {
    method: 'POST',
    body: { email: 'a@b.com', senha: 'segredo' },
    token: 'jwt-token',
  });

  assert.deepEqual(result, { token: 'abc' });
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers['Content-Type'], 'application/json');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer jwt-token');
  assert.equal(calls[0].init.body, JSON.stringify({ email: 'a@b.com', senha: 'segredo' }));
});

test('envia a chave de idempotência sem alterar os demais headers', async () => {
  const { fetchImpl, calls } = createFetch(respond({ body: { ok: true } }));
  await requestJson(fetchImpl, 'http://api.test/api/mutation', {
    method: 'POST',
    token: 'jwt-token',
    idempotencyKey: 'operation-123',
  });
  assert.equal(calls[0].init.headers['Idempotency-Key'], 'operation-123');
});

test('resposta 200 com corpo vazio retorna null', async () => {
  const { fetchImpl } = createFetch(respond({ body: '   ' }));
  assert.equal(await requestJson(fetchImpl, 'http://api.test/api/vazio'), null);
});

test('resposta ok com JSON inválido gera ApiError de resposta inválida', async () => {
  const { fetchImpl } = createFetch(respond({ body: '<html>não é json</html>' }));

  await assert.rejects(
    () => requestJson(fetchImpl, 'http://api.test/api/x'),
    (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.message, INVALID_RESPONSE_MESSAGE);
      assert.equal(error.status, 200);
      return true;
    },
  );
});

test('erro HTTP com mensagem do backend preserva status e payload', async () => {
  const payload = { mensagem: 'Comida insuficiente.' };
  const { fetchImpl } = createFetch(respond({ ok: false, status: 400, body: payload }));

  await assert.rejects(
    () => requestJson(fetchImpl, 'http://api.test/api/feed'),
    (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.message, 'Comida insuficiente.');
      assert.equal(error.status, 400);
      assert.deepEqual(error.payload, payload);
      return true;
    },
  );
});

test('erro HTTP sem JSON gera mensagem genérica com o status', async () => {
  const { fetchImpl } = createFetch(respond({ ok: false, status: 502, body: 'gateway timeout' }));

  await assert.rejects(
    () => requestJson(fetchImpl, 'http://api.test/api/x'),
    (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.message, 'Erro inesperado do servidor (HTTP 502).');
      assert.equal(error.status, 502);
      return true;
    },
  );
});

test('falha de rede gera ApiError com mensagem amigável e status 0', async () => {
  const fetchImpl = async () => {
    throw new TypeError('fetch failed');
  };

  await assert.rejects(
    () => requestJson(fetchImpl, 'http://api.test/api/x'),
    (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.message, NETWORK_ERROR_MESSAGE);
      assert.equal(error.status, 0);
      return true;
    },
  );
});

test('falha ao ler o corpo gera erro de rede', async () => {
  const { fetchImpl } = createFetch(respond({ failText: true, status: 500 }));

  await assert.rejects(
    () => requestJson(fetchImpl, 'http://api.test/api/x'),
    (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.message, NETWORK_ERROR_MESSAGE);
      return true;
    },
  );
});

test('getRequestErrorMessage expõe ApiError e SessionStorageError sem vazar erros internos', () => {
  assert.equal(getRequestErrorMessage(new ApiError('Falhou', 400, null)), 'Falhou');
  assert.equal(
    getRequestErrorMessage(new SessionStorageError('write', new Error('detalhe interno'))),
    'Não foi possível salvar a sessão neste dispositivo. Tente novamente.',
  );
  assert.equal(getRequestErrorMessage(new Error('detalhe interno')), 'Não foi possível concluir a operação.');
  assert.equal(getRequestErrorMessage('texto', 'Fallback custom'), 'Fallback custom');
});

test('isUnauthorizedError identifica apenas ApiError 401', () => {
  assert.equal(isUnauthorizedError(new ApiError('x', 401, null)), true);
  assert.equal(isUnauthorizedError(new ApiError('x', 403, null)), false);
  assert.equal(isUnauthorizedError(new Error('x')), false);
});

test('getPayloadMessage extrai apenas mensagens não vazias', () => {
  assert.equal(getPayloadMessage({ mensagem: 'Erro real' }), 'Erro real');
  assert.equal(getPayloadMessage({ mensagem: '   ' }), null);
  assert.equal(getPayloadMessage({}), null);
  assert.equal(getPayloadMessage(null), null);
  assert.equal(getPayloadMessage('texto'), null);
});
