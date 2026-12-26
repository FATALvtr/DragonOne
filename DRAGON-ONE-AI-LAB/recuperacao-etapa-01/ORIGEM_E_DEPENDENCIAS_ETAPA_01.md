# Dragon One — Recuperação da Etapa 01 (Fundação da Ilha)

## Origem dos arquivos
Os arquivos são os da entrega original da Etapa 01 (`dragon-one-etapa-01-fundacao-ilha.zip`), sem alteração. Foram conferidos byte a byte (cmp) com a cópia-base da Etapa 01 guardada no workspace; os 4 arquivos abaixo são, portanto, anteriores à Etapa 02 (`island-scene.tsx` não importa `island-interaction` nem `use-island-interaction`). Nada foi reescrito, gerado de novo ou criado vazio. O GitHub e o repositório não foram modificados.

Os três primeiros também são idênticos aos arquivos atuais do repositório local (a Etapa 02 não os alterou). Só `island-scene.tsx` mudou na Etapa 02; aqui está a versão anterior.

| Arquivo | Linhas | Existe na entrega original |
|---|---|---|
| client/src/components/game/island/island-grid.ts | 400 | sim |
| client/src/components/game/island/island-projection.ts | 500 | sim |
| client/src/components/game/island/island-scene-model.ts | 442 | sim (arquivo extra criado na Etapa 01) |
| client/src/components/game/island/island-scene.tsx | 403 | sim (versão-base da Etapa 01) |

Extras da mesma entrega: 3 testes (client/test/island-*.test.mjs), island-foundation.patch, RELATORIO_ETAPA_01_FUNDACAO_ILHA.md e verificacao-react-native-web/.

## Módulos locais necessários
Nenhum além dos próprios 4 arquivos. Grafo de imports locais:
- island-grid.ts: nenhum.
- island-projection.ts: island-grid.ts
- island-scene-model.ts: island-grid.ts, island-projection.ts
- island-scene.tsx: island-grid.ts, island-projection.ts, island-scene-model.ts

## Dependências externas (não incluídas, já existem no projeto)
- react (hooks) e react-native (View, Image, Text, StyleSheet e tipos): usados por island-scene.tsx; island-scene-model.ts só importa tipos de react-native.
- `@/lib/types` (client/src/lib/types.ts do repositório): somente tipos `OwnedDragon`, `WorldBuilding`, `WorldResponse` em island-scene-model.ts (import type, apagado em tempo de execução).
- Nenhum pacote novo; package.json e lock não são tocados.
- Os imports usam extensão `.ts` explícita (convenção do repositório); testes usam node:test.

## SHA-256
```
ba6af6cbfba24be30d8c503bffaf0bd1d93d05614a7aae150bb4508d363644e7  client/src/components/game/island/island-grid.ts
c6653d902476e945d401ab32288aa689c3eb72ce33e25dfe23fdcb58ef47fd61  client/src/components/game/island/island-projection.ts
8812d74c58a9b527e21334b4f3f918cf86a624cffe756db7b34a3ff7a75c1303  client/src/components/game/island/island-scene-model.ts
642662952e1d3e465d19d1164a4d1142f92998af64dbff44233312a9541b1ad0  client/src/components/game/island/island-scene.tsx
51f54a50a55bd1bbb255c789adaa87adfda5d3a5f02158f77d4a4342f4981e48  client/test/island-grid.test.mjs
168bbde02df75a9dd3db27510ead1449326a69a2a3806fadcaa285deba9fdcdd  client/test/island-projection.test.mjs
799375e40c899f661db52596afb768837fd62e74f8747656aa73f80ed2e78d14  client/test/island-scene-model.test.mjs
```

## Como aplicar
Copie a pasta client/ sobre a do projeto (arquivos novos), ou aplique island-foundation.patch com `git apply` na base original do repositório (verificado na entrega original).
