# Relatório Final da FASE 0 — Dragon One

**Data:** 2026-12-23  
**Branch:** `update/dragon-city-26-17-1`  
**Modo:** auditoria somente leitura, sem alteração de código, banco, configuração, dependência ou histórico Git.  
**Classificação:** `CONFIRMADO` = observado diretamente; `INFERIDO` = conclusão baseada em evidências; `PROPOSTO` = desenho recomendado; `DESCONHECIDO` = sem evidência no repositório.  
**Adendos:** `P` (complemento EVH e decisões `D-13..D-24`) e `Q` (decisões de produto `D-01..D-12`); o adendo `Q` prevalece sobre referências históricas A–O/P a decisões de produto pendentes.

## A. Diagnóstico executivo

`CONFIRMADO` — O Dragon One possui um núcleo funcional pequeno e coerente para um MVP: cadastro, login JWT, painel do jogador, uma ilha com dois habitats iniciais, treino/alimentação de dragões, reprodução entre dragões de nível >= 4, incubação e chocagem. O backend usa Express 5 + `node:sqlite`; o cliente usa Expo 58 + React Native + Expo Router, com suporte a Android/iOS e Web.

`CONFIRMADO` — Qualidade automatizada atual: 17 testes de backend aprovados, 42 testes de cliente aprovados, `tsc --noEmit` aprovado e `npm run lint` aprovado. O banco real não foi alterado pelos testes (SHA-256 idêntico antes/depois).

`CONFIRMADO` — O produto está distante do escopo amplo definido para o Dragon One: não existem Mundo Antigo, outros mundos, integração entre mundos, evolução, cartas, social, batalhas, eventos, administração nem offline-first. Faltam políticas de produção (segurança, migrations versionadas, backup/restore testado, HTTPS, build assinado). A documentação técnica anterior resumia-se aos catálogos de assets.

`INFERIDO` — O risco principal não é técnico isolado, mas de escopo e produto: regras essenciais de referência (mundos, odds, economia, batalhas, eventos, transferências) não estão documentadas no repositório e não podem ser presumidas. A FASE 1 deve consolidar fundação e segurança; funcionalidades de jogo dependem de decisões explícitas do produto.

## B. Sistemas existentes (implementados e confirmados)

- **AUTH-001 Autenticação:** cadastro e login com e-mail/senha, `bcryptjs` custo 12, JWT com `id`/`role`, middleware Bearer, expiração configurável (`JWT_EXPIRES_IN` ou 7 dias).
- **PLAYER-001 Perfil:** `GET /api/players/me`, painel com recursos e coleção.
- **DRAGON-002 Treino e alimentação:** treino por experiência e alimentação consumindo comida.
- **BREED-001 Reprodução:** seleção de dois pais do jogador, nível mínimo 4, pais distintos e livres, receitas seed, duração de 60 s, cancelamento e conclusão.
- **BREED-002 Ovos e incubação:** ovos com incubação de 300 s, status `incubating`/`hatched`, chocagem transacional e criação do dragão na coleção.
- **Catálogo base:** 4 dragões iniciais e seus elementos.
- **Persistência:** SQLite com 13 tabelas, `foreign_keys = ON`, backup pré-existente.
- **Frontend:** telas de login, cadastro, início, ilha, reprodução e ovos; navegação nativa (`NativeTabs`) e web (`Tabs`); sessão persistida com SecureStore/localStorage.
- **Testes:** 17 backend + 42 cliente; lint e typecheck aprovados.

## C. Sistemas incompletos ou parciais

- **ISLAND-001 Ilha/habitats:** apenas uma ilha por jogador e dois habitats iniciais; sem construção, upgrade, layout, desbloqueio, produção ou expansão. A ocupação no PATCH de habitat não filtra `player_id`, e a constraint de capacidade pertence à aplicação, não ao banco.
- **DRAGON-001 Catálogo/coleção:** 4 dragões; sem filtros, raridades completas, venda, transferência ou visão detalhada.
- **INV-001/ECON-001 Recursos e economia:** apenas `ouro`, `comida` e `gemas` iniciais; sem loja, crafting, cartas, ledger, recompensas ou ralos completos.
- **WORLD-001 Mundo Normal:** `INFERIDO` — tratado como a ilha genérica atual; não há mapa de mundo, regiões ou progressão.
- **OFFLINE-001:** somente cache da sessão quando `getMe` falha por rede; nenhum dado de jogo offline, fila ou sincronização.
- **PLAT-001 Web/Android:** projeto Expo apto a desenvolvimento, mas sem política explícita de cleartext/ATS, HTTPS, assinatura ou publicação.
- **QA-001:** cobertura limitada a unidade/API; sem UI, E2E, dispositivo real, migração, backup, offline, segurança ou carga.
- **DOC-001:** documentação técnica iniciada nesta FASE 0.
- **ADMIN-001:** existe `role` CHECK `player/admin` no banco e no JWT, porém nenhuma rota, tela ou middleware administrativo.
- **Reprodução:** verifica pais livres antes de `BEGIN IMMEDIATE`, sem constraint única de sessão ativa por pai; `result_mode='admin_forced'` existe no schema, mas não há API administrativa para acioná-lo; conclusão/chocagem não possuem idempotência HTTP explícita para retries.

## D. Sistemas ausentes (confirmados)

- Mundo Antigo e qualquer outro mundo.
- Integração e transferência entre mundos.
- Evolução de dragões.
- Cartas.
- Amigos, visitas, presentes e alianças.
- Batalhas, arenas, ligas, matchmaking e ranking.
- Eventos, corridas, missões e progressão além de nível/experiência do jogador e dos dragões.
- Administração (diretório `admin/` vazio).
- Offline-first, banco local, sync, retry, timeout e resolução de conflitos.
- Recuperação de senha, refresh token, logout server-side, verificação de e-mail e gestão de conta.
- Observabilidade, health detalhado, métricas, logs estruturados e alertas.
- Migrations versionadas, rollback e política de backup/restauração.
- Camada `shared/` com contratos/tipos compartilhados.
- Testes E2E, UI, dispositivo real, segurança, carga e migração.

## E. Mapa de mundos

| Mundo | Estado | Evidência |
|---|---|---|
| Mundo Normal | Parcial | `CONFIRMADO` apenas o núcleo de ilha/habitat/coleção/reprodução; não há mapa, regiões ou requisitos de mundo. |
| Mundo Antigo | Ausente | Nenhuma tabela, rota, tela ou asset integrado. |
| Outros mundos | Ausente | Sem suporte no modelo ou na UI. |
| Regras de desbloqueio, viagem e progressão | `DESCONHECIDO` | Dependem de decisão de produto (D-01/D-02). |

O acervo legado possui imagens de ilhas temáticas (por exemplo, egípcia, grega e dungeon no catálogo), mas `CONFIRMADO` que não é carregado pelo aplicativo e não define, por si só, regras de mundo.

## F. Integração entre mundos

`CONFIRMADO` — Não existe integração entre mundos no código, banco, API ou frontend.

`PROPOSTO` — Criar, quando as regras forem aprovadas, entidades como `worlds`, `player_world_progress`, `world_requirements` e `world_transfers`, com casos de uso transacionais e auditados. A transferência deve validar propriedade, mundo de origem/destino, requisitos, custos, limites e idempotência.

`DESCONHECIDO` — Quais dragões, recursos, moedas e edifícios podem ser transferidos; se há perda, conversão, cooldown ou taxa; como eventos e ligas cruzam mundos. Essas respostas são pré-requisito para implementar WORLD-004.

## G. Arquitetura

**Atual (`CONFIRMADO`):** `server.js` → `app.js` → rotas → SQLite direto; controller apenas em autenticação; transações manuais; sem camada de domínio, validação central ou handler global de erro. Cliente Expo Router com AuthContext, módulos `lib` e componentes de UI; tipos duplicados entre client e server.

**Proposta (`PROPOSTO`):** módulos de domínio (Identity, Worlds, Dragons, Habitats, Breeding, Inventory/Economy, Social, Battle, Events/Quests, Admin, Offline/Sync, Platform), repositórios com migrations versionadas, `shared/` para contratos e validação, e rotas finas. Regras de autorização por recurso e papel no servidor. Operações críticas idempotentes e transacionais. Detalhamento completo no Documento Técnico Mestre, seção 5.

## H. Modelo de dados

`CONFIRMADO` — 13 tabelas: `players`, `dragons`, `player_dragons`, `inventory`, `audit_logs`, `game_settings`, `islands`, `habitats`, `dragon_elements`, `breeding_sessions`, `eggs`, `breeding_recipes`, `breeding_recipe_results`.

Lacunas confirmadas:
- `user_version = 0`; schema e seeds executados na carga do módulo; sem migrations versionadas/rollback.
- `database.js` cria `server/data` mesmo quando `DRAGON_ONE_DB_PATH` aponta para outro local.
- Sem CHECK de nível/experiência em `player_dragons`, quantidade >= 0 em `inventory`, datas coerentes em sessões/ovos.
- `habitats` sem unicidade/limite por elemento ou jogador além de `UNIQUE(island_id, name)`.
- `player_dragons.habitat_id` não garante habitat da mesma ilha/jogador.
- `breeding_sessions` não garante pais do mesmo jogador nem unicidade de sessão ativa por dragão.
- `breeding_recipes` mantém campo legado `offspring_dragon_id` além de `breeding_recipe_results`.
- Seeds de `dragon_elements` e resultados legados rodam a cada inicialização com `INSERT OR IGNORE`.
- Cadastro depende do dragão `id = 1` como primeiro dragão.
- `FOREIGN KEY` presente, mas comportamentos `ON DELETE` limitados a `dragon_elements` e `breeding_recipe_results`.

## I. APIs e contratos

`CONFIRMADO` — 19 endpoints: 5 públicos e 14 autenticados.

- Públicos: `GET /`, `GET /api/health`, `GET /api/dragons`, `POST /api/auth/register`, `POST /api/auth/login`.
- Jogador: `GET /api/players/me`, `GET /api/players/my-dragons`, `POST /api/players/my-dragons/:ownershipId/train`, `POST /api/players/my-dragons/:ownershipId/feed`, `GET /api/players/resources`, `GET /api/players/island`, `PATCH /api/players/my-dragons/:ownershipId/habitat`.
- Reprodução: `GET /api/breeding`, `GET /api/breeding/eggs`, `GET /api/breeding/recipes`, `POST /api/breeding/start`, `POST /api/breeding/:breedingId/cancel`, `POST /api/breeding/eggs/:eggId/hatch`, `POST /api/breeding/:breedingId/complete`.

Contratos em português (`{ mensagem }`), respostas 201 em cadastro/chocagem/start, JSON sem versionamento de API. Fragilidades: ausência de handler global de erro; `JWT_SECRET` não validado no startup; `POST /start` com janela de corrida antes da transação; rota `PATCH` registrada após `module.exports`; retry de conclusão/chocagem sem chave de idempotência.

## J. Frontend, Web e Android

`CONFIRMADO` — 46 arquivos em `client/src` (27 `.tsx`, 17 `.ts`, 2 `.css`). Rotas e telas: `sign-in`, `sign-up`, painel, ilha, reprodução e ovos. Sessão via `expo-secure-store`/`localStorage`, com fila de persistência e `operationId` contra corridas. Rede via `fetch` sem timeout/retry. Resolução de URL prefere `EXPO_PUBLIC_API_URL`, rejeita túneis e usa fallback por plataforma. Lógica de timers em UTC e poder do dragão `base + (nível - 1) * 5`.

`CONFIRMADO` — `tsc --noEmit` e `expo lint` passam. Testes Node do cliente emitem aviso `MODULE_TYPELESS_PACKAGE_JSON` por importar `.ts` diretamente sem `"type": "module"`; não causam falha. Scaffolding de template sem uso (`animated-icon*`, `collapsible`, `web-badge`, `hint-row`, `external-link`). Sem biblioteca offline, sem tratamento específico de ATS/cleartext e sem E2E.

## K. Offline-first e segurança

**Offline:** `CONFIRMADO` ausência de banco local, outbox, sync, retry ou estado de conectividade. Existe apenas fallback de sessão. O desenho proposto (Documento Técnico Mestre, seção 9) cobre banco local, idempotência, sync incremental, servidor autoritativo para economia/timers e testes de conflito. Escopo offline por funcionalidade é `DESCONHECIDO`.

**Segurança:** controles existentes são hash bcrypt custo 12, JWT assinado, middleware Bearer, queries parametrizadas, SecureStore e normalização de e-mail. Lacunas confirmadas: validação de `JWT_SECRET`, CORS aberto, ausência de rate limit/helmet/validação de e-mail e limites de payload, ausência de autorização admin, HTTP em LAN sem política de release, possível duplicidade por retry, `role` no token podendo ficar obsoleto, auditoria não verificada em todas as escritas críticas e política de backup/criptografia não documentada. A lista completa SEC-01..12 está no Documento Técnico Mestre.

## L. Dependências

`CONFIRMADO` — Backend: `bcryptjs`, `cors`, `dotenv`, `express`, `jsonwebtoken`, `node:sqlite` nativo (Node `v26.15.0`). Cliente: Expo 58, React Native 0.88, React 19, Expo Router, SecureStore, Splash Screen, Symbols, Web Browser, Reanimated, Gesture Handler, Safe Area Context, Screens, React Native Web; desenvolvimento TypeScript 6, ESLint 9 e `eslint-config-expo`. Não existem dependências de banco local/offline, validação de schemas, segurança HTTP ou E2E.

## M. Roadmap

`PROPOSTO` — FASE 1: fundação, migrations/backup, segurança, integridade e offline básico. FASE 2: mundos, ilhas, construções e habitats. FASE 3: catálogo, dragões e coleção. FASE 4: reprodução, incubação, evolução. FASE 5: inventário, cartas e economia. FASE 6: social. FASE 7: batalhas/ligas. FASE 8: eventos/missões. FASE 9: sistemas especiais. FASE 10: integração entre mundos, offline completo, performance e publicação. Critérios, dependências e entregas por fase estão no Documento Técnico Mestre, seção 12. Cada fase exige autorização explícita e aprovação da anterior.

## N. Testes e verificações executadas

| Verificação | Resultado | Evidência |
|---|---|---|
| `npm test` em `server/` | 17/17 aprovados, 0 falhas | 13 em `breeding.test.js` (3 seed + 10 API) e 4 em `player-dragons-habitat.test.js`; banco temporário e guarda contra banco real. |
| `npm test` em `client/` | 42/42 aprovados, 0 falhas | 6 `api-url`, 8 `dragon-one-api`, 10 `game-logic`, 11 `http`, 2 `session-storage-error`, 5 `session`. |
| `npx tsc --noEmit` | Código de saída 0 | Sem erros de tipo. |
| `npm run lint` | Código de saída 0 | ESLint sem erros; cache em `.expo/cache/eslint/` ignorado pelo Git. |
| `git status --short` | Vazio antes da criação dos documentos | Nenhum arquivo rastreado alterado. |
| Banco real | 13 tabelas, 135168 bytes, `foreign_key_check` vazio | Hash SHA-256 `489E935DF83EC7CE47396A5CAA8702B49EB4C4850B6F2C982FDDC0670763B7CE` inalterado após os testes. |
| Backup | 13 tabelas, 135168 bytes, `foreign_key_check` vazio | `backups/dragon-one-backup-20261221-115311.sqlite`. |

Limitações: saídas de execuções iniciais foram truncadas e depois confirmadas; não houve testes de UI/E2E/dispositivo/migração/offline/segurança/carga. Aviso `MODULE_TYPELESS_PACKAGE_JSON` no cliente é não bloqueante.

## O. Riscos, decisões pendentes, arquivos analisados e documentos

### O.1 Riscos principais

R-01 regras de referência não documentadas; R-02 ausência de migrations; R-03 invariantes incompletas de habitat/reprodução/economia; R-04 retry/duplicidade em conclusão/chocagem; R-05 ausência de offline-first; R-06 configuração insegura de produção; R-07 admin inexistente com papel no token; R-08 licenciamento incerto dos assets legados; R-09 divergência de contratos; R-10 dependência de relógio do cliente; R-11 cobertura de testes limitada; R-12 escopo excessivo sem gates. Detalhamento e mitigação no Documento Técnico Mestre.

### O.2 Decisões pendentes

D-01 regras do Mundo Normal/Antigo; D-02 outros mundos e desbloqueios; D-03 transferências entre mundos; D-04 batalhas/ligas; D-05 catálogo e curvas; D-06 evolução/odds/tempos; D-07 economia/cartas/itens; D-08 social/privacidade; D-09 eventos/missões; D-10 escopo offline e conflitos; D-11 backup/retenção/criptografia/LGPD; D-12 licença dos assets legados.

### O.3 Arquivos analisados

- **Backend:** `server/src/server.js`, `app.js`, `controllers/authController.js`, `database/database.js`, `database/seedBreedingRecipes.js`, `middleware/authMiddleware.js`, `routes/authRoutes.js`, `routes/playerRoutes.js`, `routes/breedingRoutes.js`; `server/test/breeding.test.js`, `player-dragons-habitat.test.js`; `server/package.json`.
- **Cliente (lib/config):** `client/package.json`, `app.json`, `tsconfig.json`, `README.md`, `AGENTS.md`, `src/lib/api.ts`, `api-url.ts`, `config.ts`, `dragon-one-api.ts`, `game-logic.ts`, `http.ts`, `session.ts`, `session-storage.ts`, `session-storage.web.ts`, `session-storage-error.ts`, `types.ts`.
- **Cliente (app/UI):** `src/app/_layout.tsx`, `sign-in.tsx`, `sign-up.tsx`, `(app)/_layout.tsx`, `(app)/index.tsx`, `(app)/island.tsx`, `(app)/breeding.tsx`, `(app)/eggs.tsx`; `components/app-tabs.tsx`, `app-tabs.web.tsx`; `components/game/*`; `components/animated-icon*`, `themed-text.tsx`, `themed-view.tsx`, `web-badge.tsx`, `hint-row.tsx`, `external-link.tsx`, `ui/collapsible.tsx`; `hooks/use-now.ts`, `use-theme.ts`, `use-color-scheme*`; `constants/theme.ts`, `dragon-theme.ts`; `global.css`.
- **Cliente (testes):** `test/api-url.test.mjs`, `dragon-one-api.test.mjs`, `game-logic.test.mjs`, `http.test.mjs`, `session-storage-error.test.mjs`, `session.test.mjs`.
- **Dados/ativos/config:** `server/data/dragon-one.sqlite` (somente leitura), `backups/dragon-one-backup-20261221-115311.sqlite`, `reports/asset_catalog.json`, `reports/asset_catalog.csv`, `assets/legacy-study/DragonOne-Lab/assets/`, `.gitignore`, `client/node_modules/.bin/tsc` (verificação de instalação), `client/node_modules/.bin/eslint`.
- **Estrutura:** `admin/` e `shared/` (vazios), `tools/`, `reports/`, raiz e histórico Git.

### O.4 Documentos criados/atualizados

- Criado: `reports/DOCUMENTO_TECNICO_MESTRE_DRAGON_ONE.md` — documento técnico mestre (visão geral, sistemas, arquitetura, dados, APIs, frontend, offline, segurança, rastreabilidade, roadmap, critérios, riscos, decisões, dependências, histórico).
- Criado: `reports/RELATORIO_FASE_0_DRAGON_ONE.md` — este relatório final A–O (com adendos P e Q).

### O.5 Problemas remanescentes

- Dependências de instaladores e caches: `expo lint` criou cache ignorado em `client/.expo/cache/eslint/`; nenhum arquivo versionado foi alterado.
- Os documentos foram adicionados como arquivos não rastreados (untracked); nenhum commit foi feito, conforme restrição.
- Para sair da FASE 0 é necessário aprovação do usuário sobre o escopo/regras de produto e autorização formal para iniciar a FASE 1.

## P. Adendo — Complemento documental EVH (2026-12-23)

Adendo referente ao **Gerenciamento de Eventos Históricos e Reprises (EVH)**. O conteúdo original A–O foi preservado.

### P.1 Situação documental

- Documento Técnico Mestre atualizado para a versão **1.2 (FASE 0 + complemento documental EVH + decisões EVH aprovadas)**, com o capítulo 19 completo (`19.1` a `19.16`). As decisões `D-13` a `D-24` foram registradas como `APROVADAS` em 2026-12-23; o módulo EVH permanece `PROPOSTO`, não implementado, e a aprovação não autoriza código nem a FASE 1.
- Este relatório mantém o snapshot A–O e recebe este adendo `P`; recomenda-se relê-lo em conjunto com o capítulo 19, em especial a seção `19.14`.
- Nenhum código de servidor/cliente, schema, migration, banco, configuração ou dependência foi alterado. O backup e o banco existentes permanecem preservados; não houve commit.

### P.2 Arquivos e artefatos

- `reports/DOCUMENTO_TECNICO_MESTRE_DRAGON_ONE.md`: seções 2–18 receberam referências ao EVH; capítulo 19 contém escopo, requisitos, regras, modelo, APIs, UI, operação, testes, riscos, decisões, dependências, aceite e resumo quantitativo.
- `reports/RELATORIO_FASE_0_DRAGON_ONE.md`: relatório A–O original e este adendo `P`.
- Os catálogos `reports/asset_catalog.json` e `reports/asset_catalog.csv` existentes foram mantidos sem alteração.

### P.3 Escopo funcional proposto

- Biblioteca histórica com fontes, mídia autorizada, classificação de confirmação e revisão versionada.
- Edições e versões com rascunho, validação, publicação imutável, comparação e arquivamento.
- Reprises independentes com agenda, fuso, estados persistidos, pausa, retomada, encerramento, cancelamento e recuperação após downtime.
- Participação idempotente, progresso baseado em eventos validados do servidor, ledger append-only e projeção consultável.
- Recompensas transacionais para todas as categorias aprovadas em D-17 (ouro, comida, gemas, moedas especiais, dragões, ovos, fragmentos, cartas, itens especiais, experiência, recursos específicos de cada mundo, construções, decorações e conteúdos desbloqueáveis), com limites, repetição, estoque, idempotência, saga/compensação, recibo e auditoria. O mapeamento inicial de 13 tipos prevê contrato próprio para decorações e conteúdos desbloqueáveis quando não houver domínio equivalente.
- Isolamento por mundo/multi-mundo e consistência entre progresso, claim e entrega; ranking individual, por equipe ou inexistente, e relação com missões/eventos globais conforme D-19/D-21 aprovadas.
- Painel administrativo com os quatro papéis de D-20 (administrador principal, administrador de eventos, moderador e consulta), permissões específicas, autenticação reforçada com possibilidade de MFA, revogação imediata, segregação de funções proposta, auditoria e APIs/contratos propostos; backend autoritativo.

### P.4 Números do complemento

- **103 requisitos** únicos: `EVH-LIB` 10, `EVH-EDT` 10, `EVH-REP` 8, `EVH-SCH` 13, `EVH-PAR` 11, `EVH-RWD` 18, `EVH-WLD` 8, `EVH-ADM` 16, `EVH-API` 3, `EVH-SEC` 3 e `EVH-SYNC` 3.
- **30 testes planejados** (`EVH-TST-001..030`), não executados: 17 na FASE 8A, 12 na FASE 8B e 1 nas FASES 9/10.
- **12 riscos detalhados** (`R-13..R-24`), em monitoramento, e **12 decisões EVH aprovadas** (`D-13..D-24`) em 2026-12-23; **12 decisões de produto pendentes** (`D-01..D-12`).
- **Mapeamento de recompensas para todas as categorias aprovadas em D-17**: 13 `reward_type` previstos inicialmente, com adapters/mapeamento explícito e contrato próprio para decorações e conteúdos desbloqueáveis quando necessário; modelo com 15 tabelas base propostas e 1 agregado opcional de estatísticas (`evh_stats_daily`), sem implementação.
- **4 fases de implementação EVH** (8A, 8B, 9 e 10), após as FASES 1–7.

### P.5 Dependências, ordem e aceite

- A FASE 1 (RBAC, auditoria, idempotência, scheduler persistente, migrations, backup) é pré-requisito para o EVH, condicionada às decisões aplicáveis `D-01` a `D-12` e à autorização explícita; as FASES 2–7 fornecem os domínios e adapters de jogo.
- A FASE 8A cobre o núcleo EVH e `EVH-TST-001..017`, com as decisões `D-13` a `D-24` aprovadas aplicáveis; a FASE 8B integra recompensas reais para todas as categorias de D-17 (com contrato próprio para decorações e conteúdos desbloqueáveis quando necessário) e `EVH-TST-018..029`; a FASE 9 trata multi-mundo; a FASE 10 conclui offline/performance/segurança/regressão conforme D-23/D-24 aprovadas (`EVH-TST-030`).
- Critérios globais: 103 requisitos rastreáveis, nenhuma versão publicada editável, claims/transições sem duplicidade sob concorrência, recuperação de downtime auditada com bloqueio de recompensas até validação em inconsistência, entrega de todas as categorias de recompensa reconciliada, isolamento entre mundos, autorização no servidor, regressão aprovada e documentação/runbook atualizados.

### P.6 Decisões EVH aprovadas e pendências de produto

As decisões `D-13` a `D-24` foram registradas como `APROVADAS` em **2026-12-23** e incorporadas ao Documento Técnico Mestre (seções `16.2` e `19.14`). A aprovação formaliza escolhas de produto; o EVH permanece `PROPOSTO`, não implementado, e a FASE 1 continua condicionada a autorização explícita.

| Decisão | Tema | Deliberação aprovada | Status |
|---|---|---|---|
| D-13 | Fontes e classificação das informações | Registrar fontes/evidências; classificar informações como confirmadas, inferidas, propostas ou desconhecidas; material protegido só com autorização/licença; cadastro manual sem documentação completa permitido com incertezas identificadas; histórico de versões preservado. | APROVADA |
| D-14 | Pausa de eventos e reprises | Admin pausa globalmente ou para jogadores determinados; progresso e contagem de tempo suspensos; retomada continua do ponto parado; registrar responsável, horário, motivo e retomada. | APROVADA |
| D-15 | Recuperação e downtime | Estados persistidos; recuperação automática após queda/reinício; recálculo pelo tempo real decorrido; sem duplicação de missões, progresso ou recompensas; registrar falhas/recuperações; inconsistência coloca reprise em recuperação e bloqueia recompensas até validação. | APROVADA |
| D-16 | Participação em eventos e reprises | Abertura automática para elegíveis; requisitos configuráveis (nível, mundo, quantidade de dragões e outros); progresso individual persistido; entrada tardia se habilitada; participação automática ou por inscrição. | APROVADA |
| D-17 | Categorias de recompensa | Ouro, comida, gemas, moedas especiais, dragões, ovos, fragmentos, cartas, itens especiais, experiência, recursos específicos de cada mundo, construções, decorações e conteúdos desbloqueáveis; entrega validada pelo servidor; histórico/auditoria; antidup; quantidade/limite/estoque/requisitos configuráveis; bloqueio de recompensa inexistente/incompatível; reconciliação sem duplicar prêmios; mapeamento explícito na FASE 8B. | APROVADA |
| D-18 | Entrega automática ou resgate | Recompensas automáticas ou com resgate; consulta de disponíveis/resgatadas/expiradas; resgate por jogador e evento; transação segura no servidor; cliques repetidos, reconexões e concorrência não duplicam; registro de data, jogador, evento e resultado; admin configura prazo e regras para não resgatadas. | APROVADA |
| D-19 | Ranking | Individual, por equipe ou inexistente; pontuação calculada/validada pelo servidor; critérios e desempate configuráveis; abrangência global, por mundo ou por grupo; consulta de posição/pontuação; impedir manipulação e auditar alterações; encerrar e preservar histórico. | APROVADA |
| D-20 | Administração e segurança | Papéis administrador principal, administrador de eventos, moderador e consulta; somente autorizados criam/editam/publicam/pausam/encerram; permissões específicas para ações críticas; auditoria de toda ação administrativa; revogação imediata; autenticação reforçada com possibilidade de MFA; backend valida todas as permissões. | APROVADA |
| D-21 | Missões e eventos cooperativos/competitivos | Missões individuais, cooperativas ou competitivas; diárias, semanais ou específicas; objetivos globais compartilhados; progresso contabilizado pelo servidor; metas coletivas configuráveis; admin configura metas, etapas, requisitos e recompensas; impedir contabilização duplicada. | APROVADA |
| D-22 | Datas, fuso e DST | Servidor armazena UTC; admin escolhe o fuso do evento; jogador visualiza no fuso de sua experiência; tratar DST; agendamentos, pausas, retomadas e encerramentos usam o relógio do servidor; reinício não altera horários indevidamente. | APROVADA |
| D-23 | Offline e sincronização | Consulta de informações/progresso sincronizados; cache local de eventos, missões e recompensas; ações dependentes de validação pendentes até reconexão; servidor autoridade para pontuação, conclusão, elegibilidade e entrega; sincronização idempotente; confirmação ao jogador; eventos com prazo seguem relógio do servidor offline. | APROVADA |
| D-24 | Stack, privacidade e retenção | Manter Node.js/Express/SQLite integrados ao Expo/React Native; persistência preparada para evolução; apenas dados necessários; proteger dados e restringir acesso administrativo; conservação/exclusão conforme finalidade e lei; auditoria restrita; expansão/migração sem reconstruir o módulo. | APROVADA |

- **Pendências de produto:** `D-01` a `D-12` continuam pendentes (regras do Mundo Normal/Antigo, outros mundos/desbloqueios, transferências, batalhas/ligas, catálogo/curvas, evolução/odds/tempos, economia/cartas/itens, social/privacidade, eventos/missões, escopo offline/conflitos, backup/retenção/criptografia/LGPD e licença dos assets legados).
- **Parâmetros configuráveis:** valores, limites, prazos, fórmulas, retenção, MFA, rankings, metas e políticas de conflito deixados em aberto pelo registro não foram fixados e não podem ser tratados como constantes oficiais.
- Nenhuma regra oficial foi inventada: informações não comprovadas permanecem `PROPOSTO` ou `DESCONHECIDO`.
- **Próximo passo permitido (situação do adendo P, atualizada pelo adendo Q):** revisar estes documentos. A execução da FASE 1 e qualquer alteração estrutural permanecem bloqueadas até autorização explícita do responsável.

## Q. Adendo — Decisões de produto `D-01` a `D-12` (2026-12-23)

Adendo referente às decisões de produto registradas como `APROVADAS` em **2026-12-23**. O snapshot original A–O foi preservado; o adendo P foi mantido com seu encaminhamento final ajustado por este adendo Q; referências anteriores a `D-01..D-12` como pendentes e o mapeamento antigo de numeração ficam ressalvados pelo adendo Q.

### Q.1 Situação documental

- Documento Técnico Mestre atualizado para a versão **1.3 (FASE 0 + complemento documental EVH + decisões de produto D-01 a D-24 aprovadas)**.
- `D-01` a `D-12` registradas como `APROVADAS` na seção `16.1`, com detalhamento integral em `16.1.1`; `D-13` a `D-24` permanecem aprovadas (`16.2` e `19.14`).
- A aprovação é conceitual: parâmetros não fixados permanecem configuráveis, as classificações de evidência não mudam, o EVH continua `PROPOSTO` e não há autorização para implementação nem para a FASE 1.
- Nenhum código de servidor/cliente, schema, migration, banco, configuração ou dependência foi alterado; nenhum commit foi feito.

### Q.2 Matriz das decisões de produto aprovadas

| ID | Tema | Decisão aprovada (resumo fiel) | Status |
|---|---|---|---|
| D-01 | Mundo Normal e Mundo Antigo | Mundo Normal principal/inicial com ilhas, habitats, edifícios, fazendas, dragões, recursos e progressão; Mundo Antigo independente na mesma conta, com conteúdo, regras, desafios e atividades próprios, alternância, coleção de ambos e eventos em um ou ambos; conta/autenticação/perfil geral compartilhados e dados/regras separados; sem transferência automática; compartilhamento/transferência exige regra explícita e validação backend. | APROVADA |
| D-02 | Outros mundos e desbloqueios | Arquitetura extensível; cada mundo pode ter conteúdo próprio; desbloqueio por nível, missões, conquistas, itens ou requisitos especiais configuráveis; progressão própria; informações compartilháveis conforme regras; novos mundos preservam os existentes; estados `ativo`, `bloqueado`, `temporariamente indisponível` e `futuro`. | APROVADA |
| D-03 | Transferências entre mundos | Origem registrada; proibidas transferências livres/irrestritas; compatibilidade e requisitos configuráveis; recursos exclusivos preservados salvo conversão/transferência explícita; servidor valida e registra; impedir duplicação, perda e transferências simultâneas inválidas; eventos podem conceder itens específicos. | APROVADA |
| D-04 | Batalhas, arenas e ligas | PvE/PvP, arenas, ligas, torneios e desafios; equipes variáveis por modo; elementos, atributos, habilidades, raridade e nível podem influenciar; vantagens elementais; recompensas variáveis; matchmaking configurável; servidor valida ações, resultados e recompensas. | APROVADA |
| D-05 | Catálogo de dragões | Catálogo centralizado por mundo com identificador, nome, elementos, raridade, classe, descrição e aparência; atributos evolutivos por nível; elementos únicos/múltiplos; raridades e categorias configuráveis; registrar origem, obtenção, reprodução e disponibilidade; novos dragões sem alterar existentes; enciclopédia com descobertos/não descobertos; estatísticas sem fonte confiável ficam propostas. | APROVADA |
| D-06 | Reprodução, incubação e evolução | Reprodução por compatibilidade entre dragões, elementos, raridade, classe e mundo; receitas conhecidas e resultados probabilísticos; tempos/probabilidades configuráveis; evolução por nível, experiência, recursos e requisitos; acelerações com limites configuráveis; impedir reproduções simultâneas inválidas e duplicação; servidor controla tempo, resultados e recompensas; histórico preservado; valores sem fonte confiável ficam propostos. | APROVADA |
| D-07 | Economia e inventário | Ouro, comida, gemas, moedas especiais e recursos de mundo; fontes por edifícios, habitats, fazendas e atividades; loja; cartas, fragmentos e coleções; inventário com categorias, quantidades, limites e histórico; recompensas; proteção contra duplicação, inflação e manipulação; preços, estoques, limites e disponibilidade configuráveis; movimentações auditáveis. | APROVADA |
| D-08 | Social, amizades e privacidade | Amigos, visitas, presentes e bloqueios; alianças/equipes com funções e permissões; conversas e atividades cooperativas quando habilitadas; privacidade de perfil, presença e interações; denúncias, moderação e proteção de dados; operações sociais auditáveis; funcionalidades habilitáveis/desabilitáveis por configuração administrativa. | APROVADA |
| D-09 | Eventos, missões e atividades especiais | Missões diárias, semanais, permanentes e especiais; eventos temporários configuráveis; objetivos individuais, cooperativos e competitivos; recompensas variáveis; eventos por mundo ou integrados; calendário e notificações; progresso persistente/recuperável após fechamento ou perda de conexão; histórico; painel administrativo para criar, editar, programar, pausar, retomar e encerrar; proteção contra duplicação; regras configuráveis sem alterar código. | APROVADA |
| D-10 | Construções, habitats e expansão das ilhas | Construir, melhorar, mover e remover edifícios; níveis, custos e tempos configuráveis; habitats por elemento/combinação e capacidade ampliável; fazendas, armazenamento e produção; decorações visuais e possíveis bônus; expansão por desbloqueios, níveis ou requisitos; limites por mundo/ilha; estados `construindo`, `concluído`, `melhorando`, `bloqueado`; validação de compatibilidade; painel administrativo configura custos, tempos, requisitos e disponibilidade. | APROVADA |
| D-11 | Progressão, experiência e conquistas | Níveis e XP do jogador; XP por atividades, missões, batalhas, construções e eventos; desbloqueio progressivo; conquistas comuns, raras, especiais e secretas; recompensas por conquistas e marcos; títulos, medalhas e registros; progressão independente por mundo quando aplicável; perfil com nível, XP, conquistas e estatísticas; metas configuráveis; histórico; proteção contra duplicação/manipulação; expansão sem reconstruir o sistema. | APROVADA |
| D-12 | Administração, configurações e controle geral | Painel administrativo separado; contas, perfis e permissões; criação/edição/bloqueio/desbloqueio de conteúdos; gestão de dragões, mundos, ilhas, edifícios e habitats; economia, preços, recursos e recompensas; eventos, missões e competições; batalhas, regras e balanceamento; atividades, registros e auditoria; correções de jogadores com justificativa e histórico; manutenção, disponibilidade e versões; permissões por função; configurações sem editar código-fonte. | APROVADA |

### Q.3 Validações realizadas

- **A. Mundos:** confirmado que o Mundo Normal é principal/inicial; o Mundo Antigo é independente na mesma conta; a arquitetura é extensível; não há transferência automática; qualquer transferência é explícita, validada e registrada; listas, custos, requisitos e limites específicos permanecem configuráveis; nenhuma implementação foi presumida.
- **B. Sistemas:** catálogo/elementos/raridades/evolução/habilidades (`D-05`/`D-06`/`D-11`), reprodução/ovos/incubação/eclosão (`D-06`), construções/habitats/ilhas/recursos (`D-10`/`D-07`), economia/inventário/cartas/fragmentos (`D-07`), batalhas/ligas/torneios/desafios (`D-04`), amizades/alianças/visitas/presentes/privacidade (`D-08`), missões/eventos/conquistas (`D-09`/`D-11`) e administração/configurações (`D-12`) estão coerentes com as decisões aprovadas e não contradizem os requisitos existentes.
- **C. EVH:** `D-13` a `D-24` foram preservadas; histórico/versionamento, modelos separados de edições/execuções/participação, imutabilidade de publicados, 14 categorias de `D-17`, contrato/mapeamento para categorias sem adapter, recuperação/idempotência/offline/fuso/auditoria e segurança/retenção permanecem coerentes com `D-01` a `D-12`; o EVH segue `PROPOSTO`.
- **D. Roadmap:** FASES 1–10 preservadas e atualizadas com dependências das decisões aprovadas — FASE 1 `D-12/D-23/D-24`; FASE 2 `D-01/D-02/D-10`; FASE 3 `D-05/D-07/D-11`; FASE 4 `D-06`; FASE 5 `D-07`; FASE 6 `D-08`; FASE 7 `D-04`; FASE 8A/8B `D-09/D-12/D-13..D-24`; FASE 9 `D-01..D-03` e transferências explícitas; FASE 10 `D-23/D-24`. A aprovação conceitual não libera a FASE 1.

### Q.4 Inconsistências, pendências e regras de preservação

- **Numeração corrigida:** `D-10` = construções/habitats/expansão; `D-11` = progressão/experiência/conquistas; `D-12` = administração/configurações/controle geral; `D-23` = offline/sincronização; `D-24` = backup/retenção/privacidade/segurança. O mapeamento antigo (`D-10` offline, `D-11` backup, `D-12` licença de assets) está superado por este adendo.
- **Histórico preservado:** referências a `D-01..D-12` como pendentes nas seções A–O e P descrevem o snapshot da época e ficam ressalvadas pelo adendo Q; a situação vigente está neste adendo e no Documento Técnico Mestre v1.3.
- **Parâmetros não fixados:** valores, probabilidades, preços, tempos, limites, fórmulas, catálogos, metas, recompensas específicas, políticas de conflito e requisitos detalhados não foram inventados; permanecem configuráveis e devem ser definidos antes da implementação da fase correspondente.
- **Classificações preservadas:** `CONFIRMADO`, `INFERIDO`, `PROPOSTO` e `DESCONHECIDO` continuam distintas; decisões aprovadas não convertem automaticamente código ausente em funcionalidade existente.
- **Pendências operacionais:** definir parâmetros configuráveis antes de cada fase, definir política de licenciamento/atribuição do acervo legado quando aplicável e obter autorização explícita para iniciar a FASE 1.
- **Próximo passo permitido:** revisão documental. Nenhuma implementação, migration, alteração de banco ou início de fase está autorizado.

### Q.5 Arquivos, integridade e resultados

- `reports/DOCUMENTO_TECNICO_MESTRE_DRAGON_ONE.md`: atualizado para v1.3; decisões `D-01` a `D-12` integradas em `16.1`/`16.1.1`, matriz, arquitetura, offline, roadmap, checklist, riscos, histórico e capítulo 19; `D-13` a `D-24` preservadas.
- `reports/RELATORIO_FASE_0_DRAGON_ONE.md`: snapshot A–O preservado e adendo P mantido; este adendo Q registra a consolidação de `D-01` a `D-12` e ajusta o encaminhamento final do adendo P.
- `reports/RELATORIO_CONSOLIDACAO_DECISOES_D01_D24.md`: relatório consolidado das 24 decisões, validações, pendências e integridade documental.
- Catálogos `reports/asset_catalog.json` e `reports/asset_catalog.csv`: mantidos sem alteração.
- Verificações de integridade: `103` requisitos EVH únicos, `30` testes planejados (`EVH-TST-001..030`), `12` riscos EVH (`R-13..R-24`), `12` decisões EVH e `12` decisões de produto totalizando `24` decisões `APROVADAS`; nenhum requisito essencial sem rastreabilidade e nenhum conflito de numeração remanescente no Documento Técnico Mestre.
- Nenhum código, banco, migration, configuração, dependência ou commit foi alterado; os relatórios permanecem arquivos não rastreados (untracked), conforme a restrição de escopo.
