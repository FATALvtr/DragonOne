/**
 * Testes do carregador de sprites.
 *
 * @dragon-one:mask-system
 * Gerado por tools/setup-mask-system.mjs — não editar o cabeçalho.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { SpriteRegistry } from '../src/components/game/island/sprite-registry.ts';
import { createSpriteLoader } from '../src/components/game/island/sprite-loader.ts';

const registry = new SpriteRegistry();
registry.register({ key: 'ok', kind: 'dragon', frames: [7, 8], frameDurationMs: 100 });
registry.register({ key: 'vazio', kind: 'dragon' });

const loader = createSpriteLoader(registry, moduleId =>
    moduleId === 7 || moduleId === 8 ? { uri: 'asset://' + moduleId, width: 64, height: 64 } : null
);

describe('carregador', () => {
    it('resolve o quadro pedido', () => {
        const result = loader.resolveFrame('ok', 1);

        assert.equal(result.ok, true);
        assert.equal(result.sprite.uri, 'asset://8');
    });

    it('dá a volta no índice de quadro', () => {
        assert.equal(loader.resolveFrame('ok', 5).frameIndex, 1);
        assert.equal(loader.resolveFrame('ok', -1).frameIndex, 1);
    });

    it('reporta sprite ausente e quadro ausente', () => {
        assert.equal(loader.resolveFrame('nada', 0).reason, 'SPRITE_UNREGISTERED');
        assert.equal(loader.resolveFrame('vazio', 0).reason, 'FRAME_MISSING');
    });

    it('reporta módulo não resolvível', () => {
        const quebrado = new SpriteRegistry();
        quebrado.register({ key: 'x', kind: 'building', frames: [99] });

        assert.equal(createSpriteLoader(quebrado, () => null).resolveFrame('x', 0).reason, 'UNRESOLVABLE_MODULE');
    });

    it('calcula quadro por tempo', () => {
        assert.equal(loader.frameForTime('ok', 0), 0);
        assert.equal(loader.frameForTime('ok', 150), 1);
        assert.equal(loader.frameForTime('ok', 250), 0);
    });

    it('deriva quadro de camada por módulo do índice mestre', () => {
        assert.equal(loader.layerFrame('ok', 0), 0);
        assert.equal(loader.layerFrame('ok', 3), 1);
        assert.equal(loader.layerFrame('vazio', 42), 0);
    });
});
