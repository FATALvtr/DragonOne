import { build } from '/home/claude/island-lab/node_modules/esbuild/lib/main.js';
const C = '/home/claude/fatalvtr/dragonone/client/node_modules';
await build({
  entryPoints: ['/home/claude/island-lab/smoke/entry.tsx'], bundle: true, platform: 'node', format: 'cjs',
  outfile: '/tmp/island-smoke.cjs', jsx: 'automatic', logLevel: 'error',
  alias: { 'react-native': `${C}/react-native-web`, react: `${C}/react`, 'react-dom': `${C}/react-dom`, 'react-test-renderer': `${C}/react-test-renderer` },
  nodePaths: [C],
});
