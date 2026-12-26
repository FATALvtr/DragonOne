import test from 'node:test';
import assert from 'node:assert/strict';

import { parseStoredSession, serializeStoredSession } from '../src/lib/session.ts';

const player = {
  id: 1,
  username: 'treinador',
  email: 'treinador@example.com',
  level: 1,
  experience: 0,
};

test('serializa e restaura a sessão armazenada', () => {
  const raw = serializeStoredSession({ token: 'jwt-abc', player });
  assert.deepEqual(parseStoredSession(raw), { token: 'jwt-abc', player });
});

test('retorna null para valores ausentes ou inválidos', () => {
  assert.equal(parseStoredSession(null), null);
  assert.equal(parseStoredSession(undefined), null);
  assert.equal(parseStoredSession(''), null);
  assert.equal(parseStoredSession('{json inválido'), null);
  assert.equal(parseStoredSession('null'), null);
  assert.equal(parseStoredSession('"texto"'), null);
});

test('rejeita sessão sem token válido', () => {
  assert.equal(parseStoredSession(JSON.stringify({ player })), null);
  assert.equal(parseStoredSession(JSON.stringify({ token: '', player })), null);
  assert.equal(parseStoredSession(JSON.stringify({ token: '   ', player })), null);
  assert.equal(parseStoredSession(JSON.stringify({ token: 123, player })), null);
});

test('rejeita jogador com campos obrigatórios inválidos', () => {
  assert.equal(parseStoredSession(JSON.stringify({ token: 'ok', player: null })), null);
  assert.equal(parseStoredSession(JSON.stringify({ token: 'ok', player: {} })), null);
  assert.equal(
    parseStoredSession(JSON.stringify({ token: 'ok', player: { ...player, id: '1' } })),
    null,
  );
  assert.equal(
    parseStoredSession(JSON.stringify({ token: 'ok', player: { ...player, username: 5 } })),
    null,
  );
  assert.equal(
    parseStoredSession(JSON.stringify({ token: 'ok', player: { ...player, level: null } })),
    null,
  );
});

test('preserva campos extras do jogador', () => {
  const fullPlayer = { ...player, role: 'player', created_at: '2026-12-21 12:00:00' };
  const parsed = parseStoredSession(serializeStoredSession({ token: 'ok', player: fullPlayer }));
  assert.deepEqual(parsed?.player, fullPlayer);
});
