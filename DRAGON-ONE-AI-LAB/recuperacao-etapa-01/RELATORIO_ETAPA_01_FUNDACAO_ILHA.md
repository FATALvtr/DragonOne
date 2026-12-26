# Relatório — Etapa 01: Fundação da Ilha (Dragon One)

Branch local de trabalho: `feature/island-isometric-scene` (criada sobre `update/dragon-city-26-17-1`, commit `19f53b4`). Nada foi commitado nem enviado ao GitHub: a sessão só tem leitura do repositório. As entregas são arquivos novos e um patch.

## 1. Arquivos

Criados (4 fontes e 3 arquivos de teste; todos novos, nenhum arquivo existente foi alterado):

| Arquivo | Linhas | Papel |
|---|---:|---|
| `client/src/components/game/island/island-grid.ts` | 400 | Grade lógica: tipos, `createIslandGrid`, `isInsideGrid`, `getOccupiedCells`, `canPlaceObject`, `placeObject`, `removeObject`, mais `normalizeGridPosition`, `normalizeFootprint`, `resolveIslandLayout` |
| `client/src/components/game/island/island-projection.ts` | 500 | Projeção (`gridToScreen`, `screenToGrid`, `screenToNearestGrid`, `screenToCell`, `gridToScreenBounds`, `validateProjectionConfig`), câmera, profundidade, picking |
| `client/src/components/game/island/island-scene.tsx` | 403 | Componente `IslandScene` (Expo Android e Web) |
| `client/src/components/game/island/island-scene-model.ts` | 442 | **Quarto arquivo, fora da lista do briefing.** Tipos dos objetos de cena, `buildRenderables`, adaptador `WorldResponse` → cena |
| `client/test/island-grid.test.mjs` | 269 | 14 testes |
| `client/test/island-projection.test.mjs` | 421 | 22 testes |
| `client/test/island-scene-model.test.mjs` | 292 | 9 testes |

Justificativa do quarto arquivo: o runner do projeto (`node --test`) não carrega JSX nem `react-native`. Separar a lógica sem desenho de `island-scene.tsx` permitiu testá-la com o runner existente, sem nova dependência. A câmera, a profundidade e o picking ficaram em `island-projection.ts` pelo mesmo motivo.

## 2. Resultados (reexecutados depois da última alteração)

| Verificação | Resultado |
|---|---|
| `npx tsc --noEmit` (TypeScript do projeto, `strict`) | exit 0, sem erros |
| `npx expo lint` | exit 0, sem avisos |
| `npm test` (suíte completa do cliente) | **99 aprovados, 0 falhas** (linha de base antes das alterações: 54; 45 novos) |
| Render real com react-native-web (fora do repositório) | 7 verificações aprovadas, descritas abaixo |
| Patch aplicado sobre o `HEAD` original com `git apply --check` | aplica limpo |

Linha de base: `tsc` só passa com o `client/expo-env.d.ts` gerado pelo `expo start`, que é ignorado pelo Git. Sem ele, o único erro é o pré-existente `@/global.css`. Recriei o arquivo localmente e ele não entra no patch.

O render de verificação usou react-native-web e `react-test-renderer`, instalado sem salvar (`--no-save`); `package.json` e `package-lock.json` não mudaram. Ele confirmou:

- posição e tamanho exatos dos sprites com zoom 1 e 2, com a posição lógica inalterada;
- toque em objeto e em célula vazia, com zoom 1 e 2, e descarte de toques fora da ilha e de arrastos;
- losango de seleção com os vértices corretos;
- diagnóstico `missing_sprite` e avisos para layout ausente, layout inválido, projeção inválida e câmera inválida;
- CSS válido para a Web.

Esse teste encontrou um defeito real, que já está corrigido: a React Native Web converte `transform: [{ matrix }]` num `matrix()` CSS inválido (16 valores), e o losango sairia como quadrado no navegador. O losango agora usa `rotate`, `skewX` e `scale` (função `decomposeAffine`, com teste que verifica os vértices).

## 3. Convenções do backend confirmadas no código

Lidas em `server/src/services/worldBuildingService.js` e `server/src/routes/worldRoutes.js`; a grade replica as regras do backend:

- A posição `x`, `y` é o canto mínimo da área; a área é `[x, x+w) × [y, y+h)`.
- Rotação 90 ou 270 troca largura e altura, e o canto mínimo não muda. `rotation` ausente equivale a 0.
- Colisão é sobreposição de retângulos com área maior que zero; encostar nas bordas não colide.
- O layout autoritativo é `world.config.layout`. `island.layout_json` não é usado pelo backend (padrão `'{}'`), então a cena **não** o usa como layout; só informa `hasIslandLayoutJson`.
- O footprint vem do catálogo: `building.config.footprint`.
- **Habitats não têm posição própria**: ocupam a área do edifício `building_id`. O adaptador os desenha na posição desse edifício e não desenha o edifício de novo.
- **Dragões só têm vínculo com habitat** (`world_habitat_id`). A posição na ilha é um slot de apresentação, derivado de forma determinística (ordem de `ownership_id`) dentro da área do habitat. Não é persistida nem regra de jogo.

## 4. Decisões que refinam ou divergem do briefing

1. **Profundidade.** Critério primário `x + y`, como no briefing, mas calculado na célula mais à frente do footprint. Para objetos 1×1 é idêntico. Um prédio 6×1 em (0,2) tem âncora 2 e frente 7; usar só a âncora o desenharia por cima de objetos que estão atrás dele (há teste). Desempate: camada, frente mais `depthBias`, `x + y`, `x` e `id`. É uma ordem total e independente da ordem de entrada.
2. **Camada de chão.** Habitat = chão, desenhado antes dos objetos em pé (edifício e dragão); sem isso um dragão dentro de um habitat grande ficaria escondido. É uma suposição minha (PROPOSTO): cada objeto aceita `layer` para sobrescrever.
3. **`screenToNearestGrid` e `screenToCell`.** Com a fórmula do briefing, o ponto inteiro é o **vértice superior** da célula. `screenToNearestGrid` faz o que o briefing pede (ponto inteiro mais próximo, por arredondamento). Para saber qual célula foi tocada, a cena usa `screenToCell` (`floor`, com tolerância de 1e-9).
4. **`rotation` obrigatório em `GridPosition`**, como no briefing. Quem lê dados da API usa `normalizeGridPosition`, que converte `undefined` em 0 como o backend.
5. **Ids de cena** são `kind:idDoBackend`. Habitat e edifício têm tabelas separadas e ids podem colidir. O `id` numérico original fica em `sourceId`.

## 5. Limitações e pendências

- **Não validado em Android real nem em navegador com captura de tela.** O comportamento visual de `transformOrigin` e das transformações no React Native nativo não foi observado; só a matemática (testes) e o HTML/CSS gerado pela React Native Web foram verificados.
- **`island.tsx` não foi alterada.** A tela atual continua intacta e a `IslandScene` ainda não está plugada nela; a integração é a próxima etapa e exige decidir onde fica a cena na tela.
- **Sprites.** A cena não tem nenhum sprite: recebe um `SpriteResolver` e não desenha nada para o que o resolvedor devolve `null` (`showFootprints` mostra só as áreas lógicas). O arquivo `sprite-registry.ts` do Venice não existe no repositório, então o contrato é meu: `SceneSprite = { source, width, height, anchorX, anchorY, scale? }`. `anchorX/anchorY` é o pixel da imagem que fica sobre o centro da área ocupada, e **precisa ser calibrado pelo registro** com base na referência. A cena não inventa esses valores. O documento mestre do projeto (D-13) já exige licença definida antes de reutilizar mídia; essa verificação fica com o registro.
- **Picking de objeto.** Usa a área do footprint e a caixa do sprite, não o contorno dos pixels: cantos transparentes de um sprite em primeiro plano também capturam o toque.
- **Profundidade.** A ordenação por chave escalar é a heurística padrão; não resolve ciclos de oclusão entre sprites altos e largos (exigiria ordenação topológica).
- **Gestos.** Pinça e arrasto não estão implementados. A câmera é controlada por props e `zoomAt` mantém fixo o ponto sob o dedo; falta ligar o reconhecimento de gestos. Os limites de zoom padrão (0,5 a 3, passo 1,25) são valores de conveniência, não calibrados contra o jogo original.
- **Dependência do catálogo.** Construções cujo `config.footprint` não esteja definido, ou sem `position` (mundo sem layout), não são desenhadas e geram diagnóstico. O backend também exige `footprint` quando há layout.
- **`MAX_GRID_CELLS` = 1.048.576** protege a memória de `createIslandGrid`; as outras funções aceitam qualquer inteiro seguro, como o backend.
- **Texto existente.** `island.tsx` já contém cadeias com codificação quebrada ("PRODUÃ‡ÃƒO"), anteriores a este trabalho. Não mexi.

## 6. Confirmações

- `git status`: apenas arquivos novos (nenhum arquivo rastreado foi modificado ou removido); `git diff` sobre arquivos rastreados está vazio.
- Nenhuma dependência instalada no projeto; `package.json` e `package-lock.json` intactos.
- Nenhuma rota, tabela ou migration alterada; nenhum APK tocado; nenhum stash existe nem foi alterado; `assets/` e `tools/` não foram tocados.
- Nenhuma funcionalidade anterior foi removida: a suíte original (54 testes) continua aprovada dentro dos 99.
