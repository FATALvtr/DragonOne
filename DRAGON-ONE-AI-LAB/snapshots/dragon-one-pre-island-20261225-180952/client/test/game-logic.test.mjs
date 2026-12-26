import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DRAGON_EXPERIENCE_PER_LEVEL,
  DRAGON_POWER_PER_LEVEL,
  dragonPower,
  formatDuration,
  formatNumber,
  getCountdownFromFinishTime,
  getElapsedProgress,
  getCountdownSeconds,
  parseServerDate,
  secondsUntilServerTime,
  splitElements,
} from '../src/lib/game-logic.ts';

test('constantes de progressão refletem o backend', () => {
  assert.equal(DRAGON_EXPERIENCE_PER_LEVEL, 100);
  assert.equal(DRAGON_POWER_PER_LEVEL, 5);
});

test('parseServerDate interpreta timestamps SQLite como UTC e ISO com offset', () => {
  assert.equal(parseServerDate('2026-12-21 12:00:00'), Date.UTC(2026, 11, 21, 12, 0, 0));
  assert.equal(parseServerDate('2026-12-21T12:00:00Z'), Date.UTC(2026, 11, 21, 12, 0, 0));
  assert.equal(parseServerDate('2026-12-21T12:00:00-03:00'), Date.UTC(2026, 11, 21, 15, 0, 0));
  assert.ok(Number.isNaN(parseServerDate('valor-invalido')));
});

test('secondsUntilServerTime arredonda para cima e nunca fica negativo', () => {
  const now = Date.UTC(2026, 11, 21, 12, 0, 0);
  assert.equal(secondsUntilServerTime('2026-12-21 12:00:10', now), 10);
  assert.equal(secondsUntilServerTime('2026-12-21 12:00:00', now), 0);
  assert.equal(secondsUntilServerTime('2026-12-21 11:59:00', now), 0);
  assert.equal(secondsUntilServerTime('invalido', now), 0);
});

test('getCountdownSeconds desconta o tempo decorrido desde a coleta', () => {
  assert.equal(getCountdownSeconds(60, 1000, 1000), 60);
  assert.equal(getCountdownSeconds(60, 1000, 6000), 55);
  assert.equal(getCountdownSeconds(60, 1000, 1000 + 59_500), 1);
  assert.equal(getCountdownSeconds(60, 1000, 100_000), 0);
  assert.equal(getCountdownSeconds(60, 5000, 1000), 60);
  assert.equal(getCountdownSeconds(-10, 1000, 1000), 0);
});

test('getCountdownFromFinishTime calcula com base em termina_em', () => {
  const fetchedAt = Date.UTC(2026, 11, 21, 12, 0, 0);
  assert.equal(getCountdownFromFinishTime('2026-12-21 12:01:00', fetchedAt, fetchedAt), 60);
  assert.equal(getCountdownFromFinishTime('2026-12-21 12:01:00', fetchedAt, fetchedAt + 25_000), 35);
  assert.equal(getCountdownFromFinishTime('2026-12-21 11:59:00', fetchedAt, fetchedAt), 0);
  assert.equal(getCountdownFromFinishTime(null, fetchedAt, fetchedAt), 0);
});

test('getElapsedProgress calcula o avanço entre iniciado_em e termina_em', () => {
  assert.equal(getElapsedProgress('2026-12-21 12:00:00', '2026-12-21 12:01:00', 60), 0);
  assert.equal(getElapsedProgress('2026-12-21 12:00:00', '2026-12-21 12:01:00', 30), 0.5);
  assert.equal(getElapsedProgress('2026-12-21 12:00:00', '2026-12-21 12:01:00', 0), 1);
  assert.equal(getElapsedProgress('2026-12-21 12:00:00', '2026-12-21 12:01:00', 120), 0);
  assert.equal(getElapsedProgress(null, '2026-12-21 12:01:00', 30), 0);
  assert.equal(getElapsedProgress('2026-12-21 12:00:00', '2026-12-21 12:00:00', 30), 0);
});

test('formatDuration formata mm:ss e h:mm:ss', () => {
  assert.equal(formatDuration(0), '00:00');
  assert.equal(formatDuration(65), '01:05');
  assert.equal(formatDuration(3599), '59:59');
  assert.equal(formatDuration(3600), '1:00:00');
  assert.equal(formatDuration(3661), '1:01:01');
  assert.equal(formatDuration(-5), '00:00');
});

test('formatNumber usa separador de milhar sem Intl', () => {
  assert.equal(formatNumber(0), '0');
  assert.equal(formatNumber(15.4), '15');
  assert.equal(formatNumber(999), '999');
  assert.equal(formatNumber(1000), '1.000');
  assert.equal(formatNumber(1234567), '1.234.567');
  assert.equal(formatNumber(-1500), '-1.500');
  assert.equal(formatNumber(Number.NaN), '0');
});

test('dragonPower aplica base_power + (nível - 1) * 5', () => {
  assert.equal(dragonPower(15, 1), 15);
  assert.equal(dragonPower(15, 4), 30);
  assert.equal(dragonPower(20, 3), 30);
  assert.equal(dragonPower(15, 0), 15);
  assert.equal(dragonPower(Number.NaN, 2), 5);
});

test('splitElements normaliza lista com primário primeiro e sem duplicatas', () => {
  assert.deepEqual(splitElements('Fogo', 'Fogo, Água'), ['Fogo', 'Água']);
  assert.deepEqual(splitElements('Água', 'Fogo,Água, Terra'), ['Água', 'Fogo', 'Terra']);
  assert.deepEqual(splitElements(null, ['Terra', 'Terra']), ['Terra']);
  assert.deepEqual(splitElements('Elétrico', null), ['Elétrico']);
  assert.deepEqual(splitElements(undefined, ''), []);
});
