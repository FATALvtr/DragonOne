import test from 'node:test';
import assert from 'node:assert/strict';

import { resolveApiBaseUrl } from '../src/lib/api-url.ts';

test('prioriza EXPO_PUBLIC_API_URL com trim e sem barras finais', () => {
  assert.equal(
    resolveApiBaseUrl({
      envUrl: '  https://api.exemplo.com/api///  ',
      platform: 'android',
      hostUri: '192.168.0.10:8081',
    }),
    'https://api.exemplo.com/api',
  );
});

test('ignora EXPO_PUBLIC_API_URL vazia e usa o padrão da plataforma', () => {
  assert.equal(
    resolveApiBaseUrl({ envUrl: '   ', platform: 'android', hostUri: null }),
    'http://10.0.2.2:3000/api',
  );
  assert.equal(
    resolveApiBaseUrl({ envUrl: '', platform: 'ios', hostUri: null }),
    'http://localhost:3000/api',
  );
});

test('Android usa 10.0.2.2 quando o host do dev server é loopback ou ausente', () => {
  for (const hostUri of [
    null,
    '',
    'localhost:8081',
    '127.0.0.1:8081',
    '[::1]:8081',
    'exp://127.0.0.1:8081',
    '0.0.0.0:8081',
  ]) {
    assert.equal(
      resolveApiBaseUrl({ platform: 'android', hostUri }),
      'http://10.0.2.2:3000/api',
    );
  }
});

test('Android físico deriva o endereço LAN a partir do hostUri', () => {
  assert.equal(
    resolveApiBaseUrl({ platform: 'android', hostUri: '192.168.0.10:8081' }),
    'http://192.168.0.10:3000/api',
  );
  assert.equal(
    resolveApiBaseUrl({ platform: 'android', hostUri: 'exp://10.0.0.25:8081' }),
    'http://10.0.0.25:3000/api',
  );
  assert.equal(
    resolveApiBaseUrl({ platform: 'android', hostUri: '[fd00::1]:8081' }),
    'http://[fd00::1]:3000/api',
  );
});

test('iOS e Web usam o host LAN do dev server e localhost como fallback', () => {
  assert.equal(
    resolveApiBaseUrl({ platform: 'ios', hostUri: '192.168.0.10:8081' }),
    'http://192.168.0.10:3000/api',
  );
  assert.equal(
    resolveApiBaseUrl({ platform: 'ios', hostUri: 'localhost:8081' }),
    'http://localhost:3000/api',
  );
  assert.equal(
    resolveApiBaseUrl({ platform: 'web', hostUri: '192.168.0.10:8081' }),
    'http://192.168.0.10:3000/api',
  );
  assert.equal(
    resolveApiBaseUrl({ platform: 'web', hostUri: null }),
    'http://localhost:3000/api',
  );
});

test('hosts de túnel e hostUri inválido caem no fallback seguro', () => {
  for (const hostUri of [
    'abc.exp.direct:80',
    'foo.ngrok-free.app:443',
    'http://',
    'host com espaco:8081',
    '[::1',
    'http://[xyz]:8081',
  ]) {
    assert.equal(
      resolveApiBaseUrl({ platform: 'ios', hostUri }),
      'http://localhost:3000/api',
    );
    assert.equal(
      resolveApiBaseUrl({ platform: 'android', hostUri }),
      'http://10.0.2.2:3000/api',
    );
  }
});
