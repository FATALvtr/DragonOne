import assert from 'node:assert/strict';
import TestRenderer, { act } from 'react-test-renderer';
import { renderToStaticMarkup } from 'react-dom/server';

import { IslandScene } from '/home/claude/fatalvtr/dragonone/client/src/components/game/island/island-scene.tsx';
import { createIslandCamera, setZoom } from '/home/claude/fatalvtr/dragonone/client/src/components/game/island/island-projection.ts';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as any).window = { Image: class { onload: any; onerror: any; set src(_v: string) {} }, devicePixelRatio: 1 };

const projection = { tileWidth: 128, tileHeight: 64, originX: 0, originY: 0 };
const layout = { width: 10, height: 10 };
const viewport = { width: 800, height: 600 };
const sprite = { source: { uri: 'test://sprite' }, width: 100, height: 200, anchorX: 50, anchorY: 180 };
const building = {
  kind: 'building' as const, id: 'building:1', sourceId: 1, spriteKey: 'k',
  position: { x: 4, y: 4, rotation: 0 as const }, footprint: { width: 1, height: 1 }, level: 1, state: 'completed' as const,
};
const camera0 = createIslandCamera({ zoom: 1, centerX: 0, centerY: 320 });

function render(props: Record<string, unknown>) {
  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(
      <IslandScene
        layout={layout} projection={projection} buildings={[building]} habitats={[]} dragons={[]}
        selectedObjectId={null} camera={camera0} resolveSprite={() => sprite} viewport={viewport}
        {...props}
      />,
    );
  });
  return renderer;
}
const flat = (style: any) => (Array.isArray(style) ? Object.assign({}, ...style.flat(Infinity).filter(Boolean)) : style) ?? {};
const images = (r: TestRenderer.ReactTestRenderer) =>
  r.root.findAll((n) => typeof n.type !== 'string' && (n.type as any).displayName === 'Image' && n.props.source);
const log: string[] = [];
const ok = (name: string) => log.push(`ok - ${name}`);

// 1) posição, tamanho e zoom
{
  const r = render({});
  const [img] = images(r);
  const s1 = flat(img.props.style);
  assert.deepEqual([s1.left, s1.top, s1.width, s1.height], [350, 88, 100, 200]);
  ok('zoom 1: sprite em (350, 88) 100×200');

  act(() => r.update(
    <IslandScene layout={layout} projection={projection} buildings={[building]} habitats={[]} dragons={[]}
      selectedObjectId={null} camera={setZoom(camera0, 2)} resolveSprite={() => sprite} viewport={viewport} />));
  const s2 = flat(images(r)[0].props.style);
  assert.deepEqual([s2.left, s2.top, s2.width, s2.height], [300, -124, 200, 400]);
  assert.deepEqual(building.position, { x: 4, y: 4, rotation: 0 });
  ok('zoom 2: sprite em (300, -124) 200×400; posição lógica inalterada');
}

// 2) toque -> objeto / célula, com e sem zoom, e tolerância de arrasto
for (const zoom of [1, 2]) {
  const pressed: unknown[] = [];
  const cells: unknown[] = [];
  const r = render({
    camera: setZoom(camera0, zoom),
    onObjectPress: (o: unknown) => pressed.push(o),
    onGridPress: (c: unknown) => cells.push(c),
  });
  const root = r.root.findAll((n) => typeof n.props.onResponderGrant === 'function')[0];
  const tap = (x: number, y: number, rx = x, ry = y) => act(() => {
    root.props.onResponderGrant({ nativeEvent: { locationX: x, locationY: y } });
    root.props.onResponderRelease({ nativeEvent: { locationX: rx, locationY: ry } });
  });
  const toView = (wx: number, wy: number) => [(wx - 0) * zoom + 400, (wy - 320) * zoom + 300] as const;

  tap(...toView(0, 288));                      // centro da célula (4,4)
  assert.equal(pressed.length, 1);
  assert.equal((pressed[0] as any).id, 'building:1');
  assert.equal(pressed[0], building);

  tap(...toView(64, 64));                      // centro da célula (1,0), vazia
  assert.deepEqual(cells, [{ x: 1, y: 0 }]);

  tap(...toView(0, 288 + 5000));               // muito além da ilha
  tap(...toView(1e5, 0));
  assert.equal(cells.length, 1);

  const before = pressed.length;
  tap(...toView(0, 288), ...toView(0, 288).map((v) => v + 50) as [number, number]); // arrasto
  assert.equal(pressed.length, before);
  ok(`zoom ${zoom}: toque seleciona objeto, célula vazia dispara onGridPress, fora/arrasto ignorados`);
}

// 3) seleção desenha a área lógica (rotate·skewX·scale) sem sprite fictício
{
  const r = render({ selectedObjectId: 'building:1', resolveSprite: () => null });
  assert.equal(images(r).length, 0);
  const diamonds = r.root.findAll((n) => n.props?.style && flat(n.props.style).transformOrigin === 'top left');
  assert.ok(diamonds.length >= 1);
  const t = flat(diamonds[0].props.style).transform;
  assert.deepEqual(t.map((x: any) => Object.keys(x)[0]), ['rotate', 'skewX', 'scaleX', 'scaleY']);
  const rad = (v: string) => parseFloat(v);
  const [rot, skew, sx, sy] = [rad(t[0].rotate), rad(t[1].skewX), t[2].scaleX, t[3].scaleY];
  const apply = ([x, y]: number[]) => {
    const sc = [x * sx, y * sy]; const sk = [sc[0] + Math.tan(skew) * sc[1], sc[1]];
    return [sk[0] * Math.cos(rot) - sk[1] * Math.sin(rot), sk[0] * Math.sin(rot) + sk[1] * Math.cos(rot)];
  };
  const near = (p: number[], q: number[]) => assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-9, `${p} !≈ ${q}`);
  near(apply([100, 0]), [64, 32]);       // +x da grade → (tileW/2, tileH/2)
  near(apply([0, 100]), [-64, 32]);      // +y da grade → (−tileW/2, tileH/2)
  near(apply([100, 100]), [0, 64]);      // vértice inferior do losango 1×1
  ok('seleção sem sprite: nenhuma imagem; losango projeta os vértices corretos (1×1, zoom 1)');
}

// 4) diagnósticos e avisos explícitos
{
  let got: any[] = [];
  render({ resolveSprite: () => null, onDiagnostics: (d: any[]) => { got = d; } });
  assert.deepEqual(got.map((d) => d.code), ['missing_sprite']);
  const text = (r: TestRenderer.ReactTestRenderer) => JSON.stringify(r.toJSON());
  assert.match(text(render({ layout: null })), /Layout da ilha não configurado/);
  assert.match(text(render({ layout: { width: 0, height: 4 } })), /Layout da ilha inválido/);
  assert.match(text(render({ projection: { ...projection, tileWidth: 0 } })), /Projeção da ilha inválida/);
  assert.match(text(render({ camera: { ...camera0, zoom: 99 } })), /Câmera da ilha inválida/);
  ok('diagnóstico missing_sprite e avisos para layout ausente/inválido, projeção e câmera inválidas');
}

// 5) CSS gerado pela React Native Web é válido (sem matrix() de 16 valores)
{
  const html = renderToStaticMarkup(
    <IslandScene layout={layout} projection={projection} buildings={[{ ...building, footprint: { width: 3, height: 2 } }]} habitats={[]} dragons={[]}
      selectedObjectId="building:1" camera={camera0} resolveSprite={() => sprite} viewport={viewport} />,
  );
  const css = /transform:([^;"]+)/.exec(html)?.[1] ?? '';
  assert.match(css, /^rotate\([-0-9.e]+rad\) skewX\([-0-9.e]+rad\) scaleX\([0-9.e]+\) scaleY\([0-9.e]+\)$/);
  assert.ok(!/matrix/.test(html));
  assert.match(html, /transform-origin:top left/);
  assert.match(html, /pointer-events|r-pointerEvents/);
  ok(`CSS web válido: transform:${css}`);
}

console.log(log.join('\n'));
