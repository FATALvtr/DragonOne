/**
 * Testes de palco e máscara.
 *
 * @dragon-one:mask-system
 * Gerado por tools/setup-mask-system.mjs — não editar o cabeçalho.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
    buildMaskIndex,
    cellRectInStage,
    layerRect,
    maskRectFor,
    stageRect,
    assertStage
} from '../src/components/game/island/island-stage.ts';

const STAGE = { width: 811, height: 633 };
const ORIGIN = { x: 100, y: 50 };

describe('palco', () => {
    it('usa exatamente 811x633 na escala 1', () => {
        assert.deepEqual(stageRect(STAGE, 1, ORIGIN), { left: 100, top: 50, width: 811, height: 633 });
    });

    it('escala com o zoom mantendo a origem', () => {
        const rect = stageRect(STAGE, 2, ORIGIN);

        assert.equal(rect.width, 1622);
        assert.equal(rect.height, 1266);
        assert.equal(rect.left, 100);
    });

    it('aplica a translação da camada já escalada', () => {
        const rect = layerRect({ x: 12, y: -8 }, STAGE, 2, ORIGIN);

        assert.equal(rect.left, 124);
        assert.equal(rect.top, 34);
    });

    it('recusa palco inválido', () => {
        assert.throws(() => assertStage({ width: 0, height: 10 }));
        assert.throws(() => assertStage({ width: 10, height: 1.5 }));
    });

    it('preserva a proporção 811:633', () => {
        for (const zoom of [0.5, 1, 1.75, 3]) {
            const rect = stageRect(STAGE, zoom, ORIGIN);
            assert.ok(Math.abs(rect.width / rect.height - 811 / 633) < 1e-9);
        }
    });
});

describe('recorte da máscara', () => {
    it('recorta a célula na posição linear quando não há tabela', () => {
        const rect = cellRectInStage({ x: 3, y: 2 }, STAGE, { width: 10, height: 10 });

        assert.equal(rect.width, 81.1);
        assert.ok(Math.abs(rect.left - 243.3) < 1e-9);
    });

    it('usa o quadrado exato do SWF quando existe', () => {
        const index = buildMaskIndex([{ x: 2, y: 1, left: 300, top: 100, width: 40, height: 40 }]);

        assert.deepEqual(maskRectFor({ x: 2, y: 1 }, STAGE, { width: 10, height: 10 }, index), {
            left: 300,
            top: 100,
            width: 40,
            height: 40
        });
    });

    it('não inventa posição para célula ausente com tabela preenchida', () => {
        const index = buildMaskIndex([{ x: 0, y: 0, left: 0, top: 0, width: 40, height: 40 }]);

        assert.equal(maskRectFor({ x: 9, y: 9 }, STAGE, { width: 10, height: 10 }, index), null);
    });

    it('cai no linear apenas com índice vazio', () => {
        const rect = maskRectFor({ x: 1, y: 1 }, STAGE, { width: 10, height: 10 }, new Map());

        assert.equal(rect.width, 81.1);
    });

    it('descarta quadrado com dimensão inválida', () => {
        const index = buildMaskIndex([
            { x: 0, y: 0, left: 0, top: 0, width: 0, height: 40 },
            { x: 1, y: 0, left: 0, top: 0, width: 40, height: 40 }
        ]);

        assert.equal(index.size, 1);
        assert.equal(maskRectFor({ x: 0, y: 0 }, STAGE, { width: 10, height: 10 }, index), null);
    });
});
