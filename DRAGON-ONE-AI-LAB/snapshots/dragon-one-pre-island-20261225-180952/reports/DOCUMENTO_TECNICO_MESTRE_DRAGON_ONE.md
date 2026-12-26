# Documento Técnico Mestre — Dragon One

**Versao:** 1.6 (FASE 2 em andamento; decisoes D-01 a D-24 preservadas)  
**Data:** 2026-12-24  
**Branch auditada:** `update/dragon-city-26-17-1`  
**Escopo:** auditoria somente leitura, arquitetura, modelo de dados, APIs, frontend, offline-first, segurança, testes, riscos, decisões de produto aprovadas `D-01` a `D-12`, decisões EVH aprovadas `D-13` a `D-24`, roadmap até a FASE 10 e módulo proposto de Gerenciamento de Eventos Históricos e Reprises (EVH).  
**Situação do módulo EVH:** `PROPOSTO` — especificado somente em documentação; permanece sem implementação.  
**Decisões de produto:** `D-01` a `D-12` continuam `APROVADAS` na seção 16.1; parâmetros não fixados permanecem configuráveis.  
**Decisões EVH:** `D-13` a `D-24` continuam `APROVADAS` nas seções 16.2 e 19.14. A autorização operacional de 2026-12-24 liberou a implementação das fases; ver adendo 20 para o estado da FASE 1.

## 1. Legenda de classificação

- `CONFIRMADO`: observado diretamente no código, banco, testes ou comandos executados.
- `INFERIDO`: conclusão baseada em evidências, sem verificação direta completa.
- `PROPOSTO`: desenho recomendado, ainda não implementado nem autorizado.
- `DESCONHECIDO`: regra, requisito ou decisão sem evidência no repositório.

Estados de rastreabilidade permitidos: Não investigado, Em investigação, Identificado, Planejado, Aguardando autorização, Em implementação, Implementado, Em teste, Aprovado, Bloqueado.

Decisões de produto aprovadas pelo responsável são registradas como `APROVADA`; isso formaliza a escolha de produto e não altera a classificação de evidência nem o status `PROPOSTO` do desenho técnico.

## 2. Visão geral do estado atual

`CONFIRMADO` — O repositório contém um jogo web/Android em estágio inicial, com:

- Backend Node.js/Express 5 usando `node:sqlite` (`DatabaseSync`), CommonJS, autenticação JWT e senhas com `bcryptjs` (custo 12).
- Frontend Expo 58 / React Native 0.88 / React 19 / Expo Router, com telas de login, cadastro, painel, ilha, reprodução e ovos.
- 19 endpoints HTTP (5 públicos e 14 autenticados): 3 na aplicação, 2 de autenticação, 7 de jogador e 7 de reprodução.
- 13 tabelas SQLite, 4 dragões base, recipientes de receitas (6 receitas iniciais) e dados reais em `server/data/dragon-one.sqlite`.
- 59 testes automatizados passando (17 backend, 42 client), `tsc --noEmit` e `expo lint` sem erros.
- Acervo legado de 2928 arquivos em `assets/legacy-study/DragonOne-Lab`, não carregado pela aplicação atual.
- Ausência de documentação técnica prévia além dos catálogos de assets em `reports/`.

`INFERIDO` — O produto está funcional para um núcleo mínimo (cadastro, login, ilha, treino/alimentação, reprodução, incubação e chocagem), mas não cobre a visão completa de Dragon City descrita no escopo: múltiplos mundos, integração entre mundos, evolução, cartas, economia completa, social, batalhas, eventos, administração e offline-first.

`PROPOSTO` — O complemento documental EVH define o gerenciamento administrativo de eventos históricos e reprises (seção 19), incluindo biblioteca histórica, criação/edição versionada, reprises independentes, agendamento/controle, participação, progresso, recompensas, escopo por mundo, painel administrativo, APIs, persistência, segurança, riscos, decisões e testes. O módulo não está implementado e depende das fases 1 a 7 e 9/10 para integrações completas.

## 3. Escopo funcional e mapa de sistemas

| ID | Sistema | Estado | Classificação | Evidência / lacuna |
|---|---|---|---|---|
| AUTH-001 | Autenticação (cadastro/login/JWT) | Implementado | CONFIRMADO | `authRoutes.js`, `authController.js`, `authMiddleware.js`; sem recuperação de senha, refresh token, rate limit ou logout server-side. |
| PLAYER-001 | Perfil e painel do jogador | Implementado (básico) | CONFIRMADO | `GET /api/players/me`, tela `(app)/index.tsx`; sem edição de perfil. |
| ISLAND-001 | Ilha e habitats | Parcial | CONFIRMADO | Tabelas `islands`/`habitats`; uma ilha por jogador (`UNIQUE`), dois habitats iniciais (Fogo/Água, capacidade 2); sem construção, upgrade, layout ou desbloqueio. Escopo conceitual aprovado em D-10; custos, tempos, limites e expansão seguem configuráveis. |
| DRAGON-001 | Catálogo e coleção de dragões | Parcial | CONFIRMADO | 4 dragões iniciais e elementos múltiplos; sem raridades completas, catálogo extenso, filtros, venda ou transferência. Escopo conceitual aprovado em D-05; catálogo, raridades e valores específicos permanecem configuráveis e não fixados. |
| DRAGON-002 | Treino e alimentação | Implementado (básico) | CONFIRMADO | `POST .../train`, `POST .../feed`; `feed` consome comida e treina; sem curva/limite de nível documentado além do código. Progressão e experiência têm escopo aprovado em D-11; curvas e valores são configuráveis. |
| INV-001 | Inventário e recursos | Parcial | CONFIRMADO | Tabela `inventory` (`ouro`, `comida`, `gemas`); sem loja, crafting, cartas, itens consumíveis gerais ou histórico econômico. Escopo aprovado em D-07 e D-10; preços, limites, estoques e regras de balanceamento são configuráveis. |
| BREED-001 | Reprodução | Implementado | CONFIRMADO | `POST /api/breeding/start`, cancelamento e conclusão; exige nível >= 4, pais distintos e livres; sem odds/regras completas de referência. Escopo conceitual aprovado em D-06; probabilidades, tempos e receitas específicas são configuráveis e não fixados. |
| BREED-002 | Incubação e chocagem | Implementado | CONFIRMADO | `eggs`, `POST .../hatch`, timers de 300 s no seed; sem aceleradores, fila de incubação ou múltiplas chocadeiras. Escopo de incubação, aceleração e tempos aprovado em D-06; parâmetros são configuráveis. |
| BREED-003 | Evolução | Ausente | CONFIRMADO | Nenhuma tabela, rota ou tela de evolução. Regras conceituais aprovadas em D-06 (nível, experiência, recursos, requisitos e formas especiais quando definidas); implementação ausente. |
| WORLD-001 | Mundo Normal | Parcial | INFERIDO | Existe apenas uma ilha genérica; não há mapa de mundo, progressão de ilhas ou regiões no Mundo Normal. D-01 aprova o Mundo Normal como principal/inicial com ilhas, habitats, edifícios, fazendas, dragões, recursos e progressão; parâmetros são configuráveis. |
| WORLD-002 | Mundo Antigo | Ausente | CONFIRMADO | Sem entidades, rotas, telas ou regras. D-01 aprova o Mundo Antigo como mundo independente na mesma conta; conteúdo específico é configurável e não fixado. |
| WORLD-003 | Outros mundos | Ausente | CONFIRMADO | Sem entidades ou suporte a mundos adicionais. D-02 aprova arquitetura extensível, estados de mundo, progressão própria e desbloqueios configuráveis. |
| WORLD-004 | Integração entre mundos | Ausente | CONFIRMADO | Sem transferência de dragões/recursos, requisitos de desbloqueio ou sincronização entre mundos. D-03 aprova regras gerais: origem registrada, sem transferência automática, compatibilidade/requisitos configuráveis, recursos exclusivos preservados salvo conversão explícita, validação e registro no servidor; listas, custos e limites específicos são configuráveis e não fixados. |
| CARD-001 | Cartas | Ausente | CONFIRMADO | Sem modelo, API ou UI. Cartas, fragmentos e coleções integram o escopo econômico aprovado em D-07; regras específicas são configuráveis. |
| ECON-001 | Economia completa | Parcial | CONFIRMADO | Apenas recursos iniciais e consumo simples de comida; sem fontes/ralos completos, preços, recompensas ou marketplace. Escopo aprovado em D-07; preços, estoques, limites e disponibilidade são configuráveis. |
| SOCIAL-001 | Amigos, visitas, presentes e alianças | Ausente | CONFIRMADO | Sem modelo, API ou UI. Escopo aprovado em D-08, incluindo privacidade, moderação e auditoria; limites e funcionalidades são configuráveis. |
| BATTLE-001 | Batalhas, arenas e ligas | Ausente | CONFIRMADO | Sem modelo, API ou UI. D-04 aprova escopo de PvE/PvP, arenas, ligas, torneios, equipes variáveis, elementos, recompensas e matchmaking configurável; fórmulas, valores e critérios específicos são configuráveis e não fixados. |
| EVENT-001 | Eventos, corridas, missões e progressão | Ausente | CONFIRMADO | Sem modelo, API ou UI. D-09 e D-11 aprovam escopo de missões, eventos, calendário, progresso, conquistas e administração; calendários, metas e recompensas específicos são configuráveis e não fixados. |
| EVH-001 | Biblioteca de eventos históricos | Ausente no código; especificado | CONFIRMADO / PROPOSTO | Nenhuma tabela, rota ou tela existe (`CONFIRMADO`); requisitos e modelo propostos na seção 19 (`PROPOSTO`). |
| EVH-002 | Edições, versões e reprises de eventos | Ausente no código; especificado | CONFIRMADO / PROPOSTO | Preservação histórica, versões imutáveis e reprises independentes descritas na seção 19. |
| EVH-003 | Agendamento, participação, progresso e recompensas EVH | Ausente no código; especificado | CONFIRMADO / PROPOSTO | Controle server-authoritative, participação, progresso, claims e integrações com as categorias de recompensa aprovadas em D-17 na seção 19. |
| ADMIN-001 | Administração | Ausente | CONFIRMADO | `admin/` está vazio; existe `role` no JWT, mas nenhuma rota ou middleware de autorização administrativa. Escopo aprovado em D-12 (painel separado, permissões, configuração de conteúdos/economia/eventos/regras, auditoria e manutenção); funcionalidades são configuráveis. |
| OFFLINE-001 | Offline-first e sincronização | Ausente | CONFIRMADO | Apenas fallback de sessão em cache quando `/players/me` falha por rede; sem banco local, fila, retry, resolução de conflitos ou sync. D-23 aprova o recorte offline de EVH; escopo offline das demais funcionalidades permanece não fixado/configurável. |
| QA-001 | Testes automatizados | Parcial | CONFIRMADO | 59 testes unitários/de API passando; sem testes de UI, E2E, dispositivo real, migração, backup, offline ou segurança. |
| DOC-001 | Documentação técnica | Em elaboração | CONFIRMADO | Este documento e o relatório A–O (com adendos P e Q) são os primeiros documentos técnicos do projeto. |
| ASSET-001 | Acervo legado | Identificado | CONFIRMADO | 2928 arquivos catalogados, sem uso pelo app; licenciamento e proveniência exigem cautela. D-13 e D-24 aprovam preservação histórica com mídia autorizada e requisitos de licença, atribuição, retenção, privacidade e segurança; parâmetros específicos permanecem configuráveis. |
| PLAT-001 | Publicação Web/Android | Parcial | CONFIRMADO | Expo configurado para Web (`output: server`) e Android; sem política explícita de cleartext/ATS, build de produção ou assinatura verificada. |

## 4. Arquitetura atual

`CONFIRMADO`

- Monorepo simples com `server/`, `client/`, `assets/`, `reports/`, `tools/`, `backups/`; `admin/` e `shared/` vazios.
- Backend em camadas leves: `server.js` → `app.js` → rotas → controllers (somente autenticação) e acesso direto ao SQLite nas rotas.
- Sem camada de domínio/serviços, sem repositórios, sem validação centralizada e sem tratamento global de erros.
- Transações manuais com `BEGIN`, `BEGIN IMMEDIATE`, `COMMIT` e `ROLLBACK` dentro dos handlers.
- Frontend Expo Router com rotas autenticadas em `client/src/app/(app)` e públicas em `client/src/app/sign-in.tsx` e `sign-up.tsx`.
- Estado de autenticação em React Context (`AuthProvider`), persistência de sessão via `expo-secure-store` (nativo) ou `localStorage` (web).
- Comunicação HTTP isolada em `dragon-one-api.ts` sobre `requestJson` (`http.ts`), com resolução de URL em `api-url.ts`.
- Sem `shared/` de tipos/regras entre backend e frontend: os contratos são duplicados manualmente.

## 5. Arquitetura modular proposta (FASE 10 e anteriores)

`PROPOSTO`

### 5.1 Módulos de domínio

Cada módulo deve concentrar regras, casos de uso, validação, persistência e contratos:

1. **Identity**: jogador, autenticação, sessão, papéis, auditoria.
2. **Worlds**: definição de mundos, ilhas, regiões, desbloqueios, energia/recursos por mundo e viagens.
3. **Dragons**: catálogo, elementos, raridades, coleção, treino, alimentação, evolução e poder.
4. **Habitats**: construção, capacidade, compatibilidade, posicionamento e produção.
5. **Breeding**: receitas, elegibilidade, filas, incubação, chocagem, probabilidades e resultado forçado administrativo.
6. **Inventory/Economy**: itens, cartas, moedas, recompensas, custos e transações.
7. **Social**: amigos, visitas, presentes, alianças e permissões.
8. **Battle**: times, arenas, ligas, turnos, matchmaking e histórico.
9. **Events/Quests**: eventos, missões, calendários, recompensas, progressão, biblioteca histórica, edições versionadas e reprises (EVH).
10. **Admin**: moderação, configuração, investigação, painel administrativo de eventos e operações auditáveis.
11. **Offline/Sync**: banco local, outbox, idempotência, versão e resolução de conflitos.
12. **Platform**: API pública, contratos compartilhados e observabilidade.

### 5.2 Regras de dependência

- Domínio não depende de Express nem de detalhes de UI.
- Rotas apenas traduzem HTTP para casos de uso.
- Acesso a dados centralizado por repositórios; migrations versionadas obrigatórias.
- `shared/` passa a conter contratos, esquemas de validação e constantes de regras quando autorizado.
- Operações de escrita críticas (reprodução, chocagem, economia, batalhas) devem ser idempotentes e transacionais.
- Autorização por recurso (jogador dono) e por papel (`admin`) aplicada no servidor.

### 5.3 Fronteiras de mundos

`PROPOSTO` — Criar um modelo de mundo parametrizado (`worlds`, `world_requirements`, `player_world_progress`, `world_transfers`), com regras de desbloqueio, custos e restrições de transferência documentadas antes da implementação. `APROVADA` (D-01 a D-03) — o Mundo Normal é principal/inicial, o Mundo Antigo é independente na mesma conta e novos mundos seguem arquitetura extensível com estados configuráveis; conta, autenticação e perfil geral são compartilhados, mas dados e regras de cada mundo permanecem separados. Não há transferência automática; qualquer compartilhamento ou transferência exige regra explícita, origem registrada, validação e registro no servidor, com recursos exclusivos preservados salvo conversão/transferência explicitamente aprovada. Listas específicas de dragões, recursos, moedas e edifícios que podem cruzar mundos, custos, requisitos e limites permanecem configuráveis e não fixados, a serem fechados antes da implementação da FASE 2/10.

### 5.4 Módulo de Eventos Históricos e Reprises (EVH)

`PROPOSTO` — O EVH é um subdomínio de Events/Quests com fronteira própria para biblioteca histórica, edições/versões imutáveis, reprises, execuções, participação, progresso e claims de recompensa. O painel administrativo consome casos de uso e APIs do domínio; o cliente do jogador consulta apenas eventos elegíveis e nunca envia progresso ou pontuação arbitrários. Recompensas são entregues por adapters transacionais dos domínios de origem (inventário/economia, dragões, ovos, construções, cartas e recursos de mundo), sempre com idempotência e auditoria. A especificação completa, requisitos `EVH-*`, modelo de dados, APIs, telas, riscos, decisões e testes estão na seção 19.

## 6. Modelo de dados atual

`CONFIRMADO` — Banco SQLite, `PRAGMA foreign_keys = ON`, `journal_mode=delete`, `user_version=0`, sem migrations versionadas. O schema é criado/alterado na carga do módulo `database.js`.

| Tabela | Colunas principais | Constraints/observações |
|---|---|---|
| `players` | `id`, `username`, `email`, `password_hash`, `role`, `level`, `experience`, `created_at` | `username` e `email` UNIQUE; `role` CHECK `player/admin`. |
| `dragons` | `id`, `name`, `element`, `rarity`, `description`, `base_power` | `name` UNIQUE; `base_power` default 10. |
| `player_dragons` | `id`, `player_id`, `dragon_id`, `level`, `experience`, `obtained_at`, `habitat_id` | FKs para `players` e `dragons`; `habitat_id` adicionado via `ALTER TABLE` com FK sem `ON DELETE`; sem CHECK de nível/experiência. |
| `inventory` | `id`, `player_id`, `item_name`, `quantity` | FK `players`; UNIQUE(`player_id`, `item_name`); sem CHECK `quantity >= 0`. |
| `audit_logs` | `id`, `player_id`, `action`, `details`, `created_at` | FK opcional para `players`; não há expurgo/índices. |
| `game_settings` | `setting_key` PK, `setting_value` | Apenas `game_name = Dragon One`. |
| `islands` | `id`, `player_id` UNIQUE, `name`, `level`, `created_at` | Uma ilha por jogador; nome default `Ilha Principal`. |
| `habitats` | `id`, `island_id`, `name`, `element`, `capacity`, `created_at` | FK `islands`; UNIQUE(`island_id`, `name`); sem CHECK de capacidade/elemento. |
| `dragon_elements` | `id`, `dragon_id`, `element` | FK `dragons` `ON DELETE CASCADE`; UNIQUE(`dragon_id`, `element`); índice por elemento. |
| `breeding_sessions` | `id`, `player_id`, `parent1_id`, `parent2_id`, `status`, `started_at`, `finishes_at`, `created_at`, `selected_offspring_dragon_id`, `result_mode`, `result_locked_at` | CHECK de status e `parent1_id != parent2_id`; FKs sem garantia de mesmo jogador; sem unicidade de sessão ativa por pai; `selected_offspring_dragon_id` FK `dragons`; `result_mode` CHECK `automatic/admin_forced`. |
| `eggs` | `id`, `breeding_id` UNIQUE, `dragon_id`, `status`, `started_at`, `finishes_at`, `hatched_at` | UNIQUE em `breeding_id`; CHECK `incubating/hatched`; sem CHECK de datas. |
| `breeding_recipes` | `id`, `parent1_dragon_id`, `parent2_dragon_id`, `offspring_dragon_id`, `chance`, `breeding_seconds`, `incubation_seconds` | CHECKs de chance/tempos e pais distintos; UNIQUE(`parent1`, `parent2`); índice por pais. Campo legado `offspring_dragon_id` permanece. |
| `breeding_recipe_results` | `id`, `recipe_id`, `offspring_dragon_id`, `weight`, `enabled`, `created_at` | FK receita `ON DELETE CASCADE`; weight > 0; enabled 0/1; UNIQUE(`recipe_id`, `offspring_dragon_id`); índice por receita. |

### 6.1 Seeds e migrações automáticas

- 4 dragões iniciais: Dragão Flamejante (Fogo, Comum, 15), Dragão Aquático (Água, Comum, 12), Dragão Terrestre (Terra, Comum, 14), Dragão Elétrico (Elétrico, Raro, 20).
- `dragon_elements` recebe o elemento principal de todos os dragões a cada inicialização via `INSERT OR IGNORE`.
- 6 receitas iniciais em `seedBreedingRecipes.js`: reprodução de 60 s e incubação de 300 s; resultados com pesos; seed idempotente quando a receita existe.
- Resultados legados são copiados de `breeding_recipes` para `breeding_recipe_results` a cada inicialização (`INSERT OR IGNORE`).
- `ALTER TABLE` inline para `player_dragons.habitat_id`, `breeding_sessions.selected_offspring_dragon_id`, `result_mode` e `result_locked_at`.
- `database.js` sempre cria `server/data` (mesmo com `DRAGON_ONE_DB_PATH` customizado) e executa todos os seeds/migrações na carga do módulo.

`INFERIDO` — Riscos estruturais: sem versão/rollback de migration; alterações podem falhar em bancos legados; constraints de integridade ausentes permitem inconsistências via escrita direta; `CHECK` de `role`/`status` limita evolução sem recriação de tabela; dependência do dragão `id = 1` no cadastro.

### 6.2 Modelo proposto para EVH (não implementado)

`PROPOSTO` — Nenhuma tabela EVH existe hoje (`CONFIRMADO`). O desenho lógico mínimo, detalhado na seção 19.8, agrupa:

- **Biblioteca histórica:** `historical_event_categories`, `historical_events`, `historical_event_revisions`, `historical_event_sources`, `historical_event_media` (fonte, confirmação, licença e checksum).
- **Edições e versões:** `event_editions`, `event_edition_versions`, `event_edition_version_worlds`, `event_stages`, `event_missions`, `event_mission_requirements`, `event_rewards`; versões publicadas/em execução são imutáveis.
- **Execução:** `event_runs`, `event_run_transitions`, com estado, janela UTC/fuso, lease, histórico de pausa e trilha de auditoria.
- **Participação/progresso:** `event_participations`, `event_progress_ledger`, `event_progress_state` (ou projeção equivalente), com eventos de domínio idempotentes e sem progresso arbitrário do cliente.
- **Recompensas:** `event_reward_claims`, `event_reward_ledger` e vínculo com o ledger transacional do domínio de economia/inventário; entrega atômica ou saga compensável.
- **Fundação administrativa:** RBAC, auditoria, idempotência e store de operações reutilizados da FASE 1; migrations versionadas obrigatórias.

A modelagem exata, índices, constraints de unicidade (especialmente escopo de participação por jogador/mundo) e estratégia de snapshots serão fechados na FASE 8A com base nas decisões aprovadas D-13 a D-24, nas decisões de produto aprovadas D-01 a D-12 e nos parâmetros que os registros aprovados deixaram configuráveis. Nenhuma migration ou alteração de banco deve ser criada sem autorização.

## 7. API HTTP

`CONFIRMADO` — 19 endpoints; 14 exigem `Authorization: Bearer <JWT>`.

### 7.1 Públicos

| Método | Rota | Comportamento |
|---|---|---|
| GET | `/` | Identificação do projeto, versão e status. |
| GET | `/api/health` | Contagem de dragões em `dragons`. |
| GET | `/api/dragons` | Catálogo base (`id, name, element, rarity, description, base_power`). |
| POST | `/api/auth/register` | Valida campos, cria jogador + primeiro dragão (`id=1`) + ilha + habitats Fogo/Água (capacidade 2) + recursos 1000/500/50; retorna 201 com jogador, sem token. |
| POST | `/api/auth/login` | Valida e-mail/senha, retorna JWT (expiração `JWT_EXPIRES_IN` ou 7d) e jogador. |

### 7.2 Autenticados — jogador

| Método | Rota | Comportamento |
|---|---|---|
| GET | `/api/players/me` | Perfil (`id, username, email, role, level, experience, created_at`). |
| GET | `/api/players/my-dragons` | Coleção com elementos agregados e `habitat_id`. |
| POST | `/api/players/my-dragons/:ownershipId/train` | Treino/ganho de experiência; valida inteiro positivo. |
| POST | `/api/players/my-dragons/:ownershipId/feed` | Alimentação com consumo de comida. |
| GET | `/api/players/resources` | Recursos (`ouro`, `comida`, `gemas`). |
| GET | `/api/players/island` | Ilha, habitats e ocupação. |
| PATCH | `/api/players/my-dragons/:ownershipId/habitat` | Posiciona/move/remove dragão; capacidade validada; ocupação atual não filtra `player_id`. |

### 7.3 Autenticados — reprodução

| Método | Rota | Comportamento |
|---|---|---|
| GET | `/api/breeding` | Sessões do jogador com pais, ovo e flag `pronta`. |
| GET | `/api/breeding/eggs` | Ovos do jogador com status, timers e dragão. |
| GET | `/api/breeding/recipes` | Receitas com pais e resultados habilitados. |
| POST | `/api/breeding/start` | Exige pais distintos, do jogador, nível >= 4 e livres; cria sessão `breeding`. |
| POST | `/api/breeding/:breedingId/cancel` | Cancela sessão (permitido inclusive após o término do timer). |
| POST | `/api/breeding/eggs/:eggId/hatch` | Choca ovo após incubação; cria `player_dragons`; retorna 201 com ovo e dragão. |
| POST | `/api/breeding/:breedingId/complete` | Conclui reprodução, gera ovo e trava resultado; honra `selected_offspring_dragon_id`. |

### 7.4 Contratos e erros

- Respostas de erro usam `{ mensagem }` em português.
- Não há handler global de erro; erros inesperados tendem a resposta 500 genérica.
- `POST /start` verifica regras antes de `BEGIN IMMEDIATE`; duas requisições concorrentes podem, em tese, violar a regra de pais livres. A constraint de unicidade de sessão ativa por pai ainda não existe.
- A rota `PATCH` de habitat está registrada depois de um `module.exports` e `req.body.habitatId` é lido antes do `try`; funciona pela mutação do mesmo objeto `router`, mas é um ponto frágil de manutenção.
- `JWT_SECRET` ausente não é validado no startup; login falha com 500 ao assinar token.
- Chocagem e conclusão usam `BEGIN IMMEDIATE`; ainda assim, idempotência HTTP (repetição por timeout/retry do cliente) precisa ser avaliada e testada.

### 7.5 Extensão proposta para EVH (não implementada)

`PROPOSTO` — Nenhum endpoint EVH existe hoje (`CONFIRMADO`). Os contratos detalhados estão na seção 19.9 e devem seguir os contratos compartilhados, validação central e envelope de erro definidos na FASE 1.

- **Administrativo:** grupos `/api/admin/event-library`, `/api/admin/event-editions`, `/api/admin/event-versions`, `/api/admin/event-runs` e `/api/admin/events/overview|audit`, além de sub-recursos de participantes, recompensas, claims e transições.
- **Jogador:** grupo `/api/events` para listar eventos elegíveis, entrar/inscrever-se, consultar participação/progresso e resgatar recompensas elegíveis.
- **Operações críticas:** `Idempotency-Key` para criação/transição/claim e `If-Match`/versão otimista para edições concorrentes; horários em UTC com fuso IANA; progresso somente por eventos internos de domínio validados no servidor.
- **Respostas:** erros novos devem usar envelope estável e códigos de domínio (`code`, `message`, `details`, `correlationId`), sem quebrar os endpoints atuais; compatibilidade e versionamento a definir na FASE 1/8A.

## 8. Frontend, Web e Android

`CONFIRMADO`

- **Rotas:** `_layout.tsx` (raiz, `Stack.Protected`), `sign-in.tsx`, `sign-up.tsx`, `(app)/_layout.tsx`, `index.tsx`, `island.tsx`, `breeding.tsx`, `eggs.tsx`.
- **Navegação:** `NativeTabs` em Android/iOS; `Tabs` web com triggers `home`, `island`, `breeding`, `eggs`.
- **Sessão:** `session.ts` valida token e jogador; `session-storage.ts` usa SecureStore; `session-storage.web.ts` usa `localStorage`.
- **AuthContext:** restaura sessão, chama `getMe`, aceita cache se a falha não for 401, limpa sessão em 401; usa `operationIdRef` e fila de persistência; login só aplica estado após persistir.
- **Rede:** `requestJson` sem timeout, sem retry e sem cancelamento; erros de rede/HTTP/JSON normalizados em `ApiError`.
- **URL da API:** prioridade `EXPO_PUBLIC_API_URL`; fallback por plataforma; hosts de túnel e `hostUri` inválidos são rejeitados para fallback seguro; suporte a IPv6.
- **Lógica de jogo no cliente:** timers UTC, contagem regressiva, progresso, formatação e poder do dragão (`base_power + (nível - 1) * 5`).
- **Tema/UI:** paleta `DragonColors`, elementos Fogo/Água/Terra/Elétrico, raridades Comum/Raro/Épico/Lendário, componentes de formulário/feedback.
- **Scaffolding sem uso identificado:** `animated-icon*`, `ui/collapsible.tsx`, `web-badge.tsx`, `hint-row.tsx`, `external-link.tsx` não são importados por nenhuma rota/tela (grep confirmou).
- **Publicação:** `app.json` sem `usesCleartextTraffic`/ATS explícitos; API padrão HTTP em LAN é adequada apenas a desenvolvimento.
- **Qualidade:** `tsc --noEmit` e `expo lint` passam; testes Node emitem `MODULE_TYPELESS_PACKAGE_JSON` ao importar `.ts` diretamente (sem `"type": "module"` no `package.json`), sem falha funcional.

### 8.1 Extensão proposta para EVH e painel administrativo (não implementada)

`PROPOSTO` — Não existe tela administrativa nem tela de eventos hoje (`CONFIRMADO`). A especificação de UI está na seção 19.10.

- **Painel administrativo (web):** biblioteca/histórico com busca, filtros, fontes e mídia autorizada; editor de evento/edição/versão com rascunho, validação, diff e publicação congelada; agenda em fuso do operador com conversão UTC; gestão de reprises com calendário, pausa/retomada/encerramento/cancelamento e confirmação; acompanhamento de participantes/progresso/claims; auditoria e visão geral operacional.
- **Cliente do jogador (web/Android):** lista de eventos elegíveis por mundo, detalhes, inscrição/entrada, acompanhamento de objetivos/etapas, indicação de horário/fuso e resgate de recompensas; estados vazios, carregando, erro, offline e sem permissão.
- **Acessibilidade e ergonomia:** navegação por teclado, contraste, foco visível, rótulos e mensagens de erro associadas, responsividade web e telas pequenas Android.
- **Regra de autoridade:** o cliente é apresentação e comando; elegibilidade, janela temporal, progresso, recompensas e transições são decididos no servidor.

## 9. Offline-first — estado e proposta

`CONFIRMADO` — Não existe persistência de dados do jogo no cliente, banco local, fila de operações, sincronização, retry ou detecção de conectividade. O único comportamento offline é exibir o jogador previamente armazenado quando `getMe` falha por erro de rede.

`PROPOSTO`

1. Banco local transacional (por exemplo SQLite no nativo e banco equivalente no web) com réplica de leitura do catálogo, coleção, ilha, fila de reprodução, ovos e recursos.
2. Outbox local para mutações, com `client_operation_id` único (UUID), timestamp do cliente, versão de entidade e idempotência no servidor.
3. Sincronização em dois sentidos com cursores/versão incremental e resolução explícita de conflitos:
   - Coleção/habitat/reprodução: validação de regras no servidor, rejeição com reconciliação.
   - Recursos/economia: lançamentos contábeis; servidor autoritativo, nunca saldo cego do cliente.
   - Batalhas/eventos: exigem definição de regras antes de qualquer desenho offline.
4. Relógio: timers ancorados em timestamps do servidor com compensação de skew; cliente não pode conceder conclusão antecipada.
5. UI de estado de sincronização (online/offline/pendente/conflito) e política de retry com backoff.
6. Plano de testes offline: perda de rede, retry após timeout, duplicidade de requisições, relógio alterado, conflito de habitat/reprodução e recuperação após reinício.

`DESCONHECIDO` — O escopo exato de funcionalidades offline fora do recorte de EVH (por exemplo, se batalhas PvP ou funcionalidades competitivas podem operar offline) não foi fixado pelas decisões de produto e permanece configurável. D-23 aprova exclusivamente o comportamento offline de eventos, missões e recompensas EVH descrito a seguir.

`PROPOSTO` — Para EVH, conforme D-23 aprovada, o cliente pode consultar offline informações e progresso já sincronizados e armazenar localmente dados de eventos, missões e recompensas conhecidos, com indicação de desatualizado. Ações dependentes de validação do servidor ficam pendentes até a reconexão e são reconciliadas com outbox idempotente (`client_operation_id`); nenhum progresso, conclusão, elegibilidade ou prêmio é concedido localmente. O servidor permanece autoridade para pontuação, conclusão, elegibilidade e entrega, a sincronização é idempotente e o jogador recebe confirmação quando as ações pendentes forem processadas. Eventos com prazo seguem o relógio do servidor mesmo offline; limites, validade da fila e reconciliação permanecem configuráveis e não podem inventar regras oficiais.

## 10. Segurança

`CONFIRMADO` — Controles existentes: hash `bcryptjs` custo 12; JWT com `id`/`role`; middleware de autenticação; `foreign_keys`; CORS e JSON parser; `expo-secure-store`; normalização de e-mail; queries parametrizadas.

`CONFIRMADO` — Lacunas e riscos:

| ID | Achado | Risco | Fase sugerida |
|---|---|---|---|
| SEC-01 | `JWT_SECRET` não validado no startup | Falha 500 e tokens previsíveis/indisponíveis | FASE 1 |
| SEC-02 | `cors()` aberto para qualquer origem | Exposição em produção | FASE 1 |
| SEC-03 | Sem rate limiting/login lockout | Força bruta e abuso | FASE 1 |
| SEC-04 | Sem helmet/headers de segurança | Superfície web | FASE 1 |
| SEC-05 | E-mail sem validação de formato/limite; senha sem limite superior | Dados inválidos e DoS por hash | FASE 1 |
| SEC-06 | Papel `admin` sem rotas/middleware de autorização | Função administrativa inexistente ou insegura quando criada | FASE 1 |
| SEC-07 | HTTP claro em LAN; sem política ATS/cleartext para release | Interceptação em produção | FASE 1/10 |
| SEC-08 | Ausência de proteção contra replay/idempotência em conclusão/chocagem | Duplicação de dragão/ovo em retry | FASE 1/4 |
| SEC-09 | Sem validação central de payload e limites de express.json | Entradas malformadas | FASE 1 |
| SEC-10 | `audit_logs` existe, mas cobertura/uso não foi verificado em todas as escritas críticas | Baixa rastreabilidade | FASE 1 |
| SEC-11 | Login inclui `role` no JWT; se papel mudar, token antigo mantém privilégio | Privilégio residual até expiração | FASE 1 |
| SEC-12 | Banco e backups locais sem política de criptografia/rotação documentada | Perda/exposição de dados | FASE 1 |

### 10.1 Segurança proposta para EVH (não implementada)

`PROPOSTO` — Requisitos `EVH-SEC-001..003` e detalhamento na seção 19.11:

- **RBAC e menor privilégio:** permissões separadas para consultar biblioteca, editar rascunho, publicar versão, agendar, pausar/retomar/encerrar/cancelar, gerenciar recompensas e consultar auditoria; negação por padrão e segregação de funções para publicação/alterações sensíveis.
- **Ações sensíveis:** conforme D-20 aprovada, operações críticas exigem autorização específica e autenticação reforçada, com possibilidade de MFA, além de justificativa e registro append-only com ator, antes/depois, correlação e motivo; acessos podem ser revogados imediatamente.
- **Integridade temporal e de estado:** relógio do servidor é autoritativo; transições validam estado atual e versão otimista (`If-Match`); operações críticas usam idempotência e transação para impedir duplicidade de recompensa.
- **Conteúdo:** validação de URLs/mídia e direitos autorais; sem confiar em HTML do cliente; sanitização e limites de tamanho; trilha de origem/fonte.
- **Abuso e disponibilidade:** rate limit nas rotas de jogador e admin, limites de payload, logs sem segredos e proteção contra enumeração de IDs.
- **Ordem de dependência:** autenticação/RBAC/auditoria/validação/idempotência da FASE 1 devem existir antes do painel EVH.

## 11. Matriz de rastreabilidade (FASE 0)

| ID | Decisão/achado | Estado | Destino |
|---|---|---|---|
| AUD-001 | Inventário de repositório, assets e manifests concluído | Identificado | FASE 0 |
| AUD-002 | Backend, schema, rotas, autenticação e testes lidos integralmente | Identificado | FASE 0 |
| AUD-003 | Frontend, sessão, rede, telas e testes lidos integralmente | Identificado | FASE 0 |
| TEST-001 | 17 testes de backend executados e aprovados | Em teste (aprovado) | FASE 0 |
| TEST-002 | 42 testes de cliente executados e aprovados | Em teste (aprovado) | FASE 0 |
| TEST-003 | `tsc --noEmit` e `expo lint` aprovados | Em teste (aprovado) | FASE 0 |
| DOC-002 | Documento Técnico Mestre criado | Em teste (aprovado) | FASE 0 |
| DOC-003 | Relatório final A–O criado, com adendos P (EVH) e Q (decisões de produto D-01..D-12) | Em teste (aprovado) | FASE 0 |
| SEC-01..12 | Lacunas de segurança registradas | Planejado | FASE 1 |
| WORLD-001..004 | Modelo de mundos e integração a especificar/implementar | Planejado (regras gerais aprovadas em D-01..D-03; parâmetros configuráveis) | FASE 2/10 |
| BREED-003 | Evolução sem evidência no repositório | Planejado (regras conceituais aprovadas em D-06; implementação ausente) | FASE 4 |
| OFFLINE-001 | Arquitetura offline-first proposta | Planejado (D-23 aprova recorte EVH; escopo geral não fixado) | FASE 1+ |
| EVH-001..003 | Biblioteca histórica, edições/versões/reprises, agendamento/participação/recompensas | Especificado (`PROPOSTO`) | FASE 8A/8B |
| EVH-REQ | 103 requisitos `EVH-*` e 30 testes `EVH-TST-001..030` | Especificado (`PROPOSTO`) | FASE 8A/8B |
| EVH-INT | Integração EVH com mundo, dragões, economia, cartas, sociais e batalhas | Dependente de outras fases | FASE 2–7, 9, 10 |
| PROD-DEC | Decisões de produto D-01..D-12 e decisões EVH D-13..D-24 | 24 decisões `APROVADAS` em 2026-12-23; parâmetros não fixados permanecem configuráveis; nenhuma implementação autorizada | Transversal |
| EVH-DEC | Decisões D-13..D-24 e riscos R-13..R-24 | D-13..D-24 aprovadas em 2026-12-23; riscos em monitoramento; EVH permanece `PROPOSTO` | FASE 8A/8B/10, condicionada à FASE 1 |

## 12. Roadmap até a FASE 10

`PROPOSTO` — Cada fase só inicia após autorização explícita, backup verificado e critérios de aceitação da fase anterior.

### FASE 1 — Fundação, integridade, segurança e offline básico
- Escopo alinhado às decisões aprovadas D-12 (administração/configurações), D-23 (recorte offline de EVH) e D-24 (backup, retenção, privacidade e segurança), sem fixar parâmetros configuráveis.
- Migrations versionadas + rotina de backup/restauração testada.
- Validação de ambiente (`JWT_SECRET`, porta, CORS whitelist), helmet, rate limit, limites de payload, handler global de erros.
- RBAC granular, middleware/admin base com autorização, segregação de funções e auditoria append-only.
- Constraints de integridade (habitat do mesmo jogador/ilha, capacidade, sessão ativa única, CHECKs econômicos).
- Idempotência de operações críticas, store de idempotência, agendador/scheduler persistente com recuperação após reinício e testes de concorrência.
- Contratos compartilhados, validação de esquema e envelope estável de erros.
- Base de banco local + outbox + sync mínimo de leitura.
- Critérios: suíte existente + novos testes de migração/backup/segurança/concorrência/idempotência/agendador passando; banco real preservado; documentação atualizada. Esta fase é pré-requisito do núcleo EVH.

### FASE 2 — Mundos, ilhas, construções e habitats
- Modelo parametrizado de mundos, progresso, desbloqueios e requisitos, conforme D-01, D-02 e D-10.
- Mundo Normal completo conforme regras gerais aprovadas em D-01; parâmetros específicos são configuráveis.
- Construção/upgrade de habitats, layout, limites e compatibilidade, conforme D-10; custos, tempos e requisitos são configuráveis.
- Contratos de eventos de domínio para desbloqueio/progresso de EVH e adapter de construção/recurso de mundo.
- Critérios: regras documentadas, telas/API, testes de autorização e invariantes de capacidade/ilha.

### FASE 3 — Dragões, catálogo e coleção
- Catálogo extensível, elementos múltiplos, raridades, filtros, detalhes, venda/transferência quando habilitada, conforme D-05 e D-07; catálogo, raridades e valores específicos são configuráveis.
- Curvas de experiência/poder e balanceamento documentados, conforme D-11; parâmetros são configuráveis.
- Adapter transacional de entrega de dragão/experiência/fragmento para recompensas futuras.
- Critérios: catálogo carregado, coleção consistente, testes de dados e UI.

### FASE 4 — Reprodução, ovos, incubação e evolução
- Receitas completas, odds, tempos, filas, aceleradores e evolução, conforme D-06; probabilidades, receitas, tempos e limites são configuráveis.
- Resultado administrativo forçado com auditoria e autorização.
- Adapter transacional de ovos/reprodução para recompensas EVH.
- Critérios: testes de tempo, concorrência, idempotência, regras de nível/pais e odds.

### FASE 5 — Inventário, cartas e economia
- Itens, cartas, fragmentos, loja, crafting, recompensas, custos e ledger econômico, conforme D-07; preços, estoques, limites e disponibilidade são configuráveis.
- Adapters transacionais de inventário/economia e integração com os demais domínios proprietários para todas as categorias de recompensa aprovadas em D-17 (ouro, comida, gemas, moedas especiais, dragões, ovos, fragmentos, cartas, itens especiais, experiência, recursos dos mundos, construções, decorações e conteúdos desbloqueáveis), com mapeamento explícito entre categoria de produto e adapter/domínio, idempotência, auditoria e estorno/compensação definidos em D-17/D-18.
- Critérios: consistência de saldo, auditoria de transações, testes de abuso.

### FASE 6 — Amigos, visitas, presentes e alianças
- Relações, privacidade, visitas, presentes, alianças, moderação e auditoria, conforme D-08; limites e funcionalidades são configuráveis.
- Eventos de domínio e adapter social para recompensas/participação EVH que dependam de interação social.
- Critérios: autorização, limites, antiabuso e testes de API/UI.

### FASE 7 — Batalhas, arenas e ligas
- Regras de batalha documentadas antes do código; times, turnos, matchmaking, ranking e histórico, conforme D-04; fórmulas, valores e critérios específicos são configuráveis.
- Eventos de domínio e adapter de batalha/ranking para objetivos e recompensas EVH.
- Critérios: simulação determinística testada, concorrência e anti-cheat.

### FASE 8A — Núcleo EVH: biblioteca, edições, reprises, agenda e participação
- Pré-requisitos: FASE 1 (RBAC, auditoria, idempotência, scheduler persistente, validação) e contratos de identidade/mundo definidos.
- Biblioteca histórica pesquisável, fontes, mídia autorizada e revisões; edições/versões congeladas e imutáveis; reprises independentes.
- Agenda em UTC/fuso IANA com scheduler persistente, recuperação após reinício, pausa/retomada/encerramento/cancelamento (semântica conforme D-14/D-15).
- Participação, ledger de progresso, resgate de recompensas com idempotência e admin MVP (CRUD/versionamento/agenda/transições/visão operacional), conforme D-09, D-12 e D-13 a D-24.
- Critérios: `EVH-LIB/EDT/REP/SCH/PAR/ADM/API/SEC/SYNC` implementados e `EVH-TST-001..017` aprovados; autorização, idempotência, concorrência, fuso/DST e recuperação testados.

### FASE 8B — Recompensas EVH, integrações e operação completa
- Adapters transacionais para todas as categorias de recompensa aprovadas em D-17, com mapeamento explícito para os domínios proprietários, compensação/estorno e resgate automático ou manual conforme D-17/D-18; proteção contra entrega parcial/duplicada; decorações e conteúdos desbloqueáveis devem ter contrato próprio antes de serem habilitados.
- Seleção elegível do jogador, histórico de eventos, participação por mundo, estatísticas e recursos administrativos completos (participantes, claims, auditoria, relatórios).
- RBAC com os quatro papéis e permissões específicas, autenticação reforçada com possibilidade de MFA, segregação de funções proposta e E2E de operações críticas, conforme D-20 aprovada.
- Critérios: `EVH-RWD/WLD` completos, `EVH-TST-018..029` aprovados e integrações da FASE 5 disponíveis.

### FASE 9 — Sistemas especiais e progressão avançada
- Sistemas especiais definidos pelo produto; integração com mundos e economia.
- Outros mundos além do Mundo Normal/Mundo Antigo, conforme D-01 a D-03, transferências explícitas e EVH multi-mundo/eventos simultâneos (`EVH-TST-030`).
- Critérios: especificação aprovada e cobertura de testes equivalente.

### FASE 10 — Integração, performance e publicação
- Integração entre mundos, offline completo incluindo política EVH conforme D-23/D-24, observabilidade, build Web/Android assinado, HTTPS e política de privacidade.
- Critérios: E2E em dispositivo real, testes de carga, restore de backup, auditoria de segurança e aceite final.

## 13. Matriz de testes

### 13.1 Executados (2026-12-23)

| Comando | Resultado | Observações |
|---|---|---|
| `npm test` em `server/` | 17/17 aprovados, 3 suítes, 0 falhas | Banco temporário por teste, guarda contra banco real; hash do banco real inalterado. |
| `npm test` em `client/` | 42/42 aprovados, 0 falhas | Avisos `MODULE_TYPELESS_PACKAGE_JSON` ao importar `.ts`; sem falha. |
| `npx tsc --noEmit` em `client/` | Código de saída 0 | Sem erros de tipo. |
| `npm run lint` em `client/` | Código de saída 0 | ESLint sem erros. |
| `git status --short` | Vazio | Nenhum arquivo rastreado alterado; somente caches ignorados. |
| SHA-256 do banco real | `489E935DF83EC7CE47396A5CAA8702B49EB4C4850B6F2C982FDDC0670763B7CE` | Igual antes/depois dos testes. |

### 13.2 Lacunas de cobertura

- Sem testes de UI/componentes, navegação, acessibilidade ou E2E Web/Android.
- Sem testes de migração de banco legado, backup/restauração, rollback e colisões `UNIQUE` sob concorrência.
- Sem testes de offline/sync, retry, timeout, relógio alterado ou duplicidade de requisições.
- Sem testes de segurança (CORS, rate limit, autorização admin, headers, limite de payload).
- Sem testes de dispositivos reais, build de produção assinado ou HTTPS.
- Sem medição de performance/carga.

### 13.3 Testes planejados para EVH (não executados)

`PROPOSTO` — Serão 30 casos rastreáveis `EVH-TST-001..030`, detalhados na seção 19.12, executados somente nas fases de implementação:

- **Núcleo (FASE 8A, 001–017):** biblioteca/fontes/licenças; rascunho e validação; congelamento de versão; imutabilidade de publicada/em execução; duplicação; reprise independente; agenda UTC/DST/mudança de fuso; pausa/retomada/encerramento/cancelamento; recuperação do scheduler após reinício; participação e elegibilidade; progresso server-authoritative; idempotência de entrada/progresso; RBAC/auditoria; concorrência/versão otimista; rejeição de progresso adulterado.
- **Recompensas e integrações (FASE 8B, 018–029):** todas as categorias de recompensa aprovadas em D-17 e respectivos adapters/mapeamentos; falha parcial/compensação; claim manual/automático duplicado/concorrente; limites/estoque/expiração; integração dragões/ovos/economia/cartas/construções/decorações/conteúdos desbloqueáveis/sociais/batalhas; multi-mundo e escopo de participação; painel admin/E2E; relatórios/estatísticas.
- **Multi-mundo e regressão (FASE 9/10, 030):** eventos simultâneos em múltiplos mundos, isolamento e regressão de elegibilidade/resgate.
- **Tipos de teste:** unidade de regras, integração de banco/transações, API/autorização, concorrência/idempotência, relógio/fuso/DST, UI/E2E e restauração de backup. Nenhum teste EVH foi executado nesta FASE 0 porque não há código EVH.

## 14. Critérios de aceitação da FASE 0

- [x] Escopo funcional completo mapeado sem redução.
- [x] Todos os arquivos de backend e frontend lidos integralmente.
- [x] Banco real inspecionado somente leitura e backup verificado.
- [x] Inventário de assets e dependências concluído.
- [x] 59 testes executados e aprovados; lint e typecheck aprovados.
- [x] Nenhum arquivo de código, banco, configuração, dependência ou commit alterado.
- [x] Documento Técnico Mestre e Relatório Final A–O criados em `reports/`; adendos P (EVH) e Q (decisões de produto D-01..D-12) incorporados.
- [x] Complemento documental EVH (seção 19 do Mestre e adendo P do Relatório) produzido e conferido como `PROPOSTO`, sem alteração de código/banco; decisões `D-13` a `D-24` registradas como `APROVADAS` em 2026-12-23, sem autorizar implementação.
- [x] Decisões de produto `D-01` a `D-12` registradas como `APROVADAS` em 2026-12-23 na seção 16.1, sem fixar parâmetros configuráveis e sem autorizar implementação.
- [ ] Autorização explícita do responsável para iniciar a FASE 1 (decisão do usuário).

## 15. Riscos consolidados

| ID | Risco | Probabilidade | Impacto | Mitigação |
|---|---|---|---|---|
| R-01 | Parâmetros oficiais e dados detalhados do jogo de referência não fixados | Alta | Alto | Decisões conceituais D-01..D-12 aprovadas; levantar e configurar catálogos, curvas, fórmulas e limites com o usuário antes de cada fase, sem inventar valores oficiais. |
| R-02 | Schema sem migrations versionadas | Alta | Alto | FASE 1: versionar migrations e testar upgrade/rollback. |
| R-03 | Invariantes de habitat/reprodução/economia incompletas | Média | Alto | Constraints + casos de uso transacionais + testes de concorrência. |
| R-04 | Retry/duplicidade em conclusão/chocagem | Média | Alto | Chaves de idempotência e testes específicos. |
| R-05 | Ausência de offline-first apesar do escopo | Alta | Alto | Arquitetura da seção 9 e entrega incremental; D-23 fixa o recorte de EVH e o escopo geral permanece configurável. |
| R-06 | Segredos/configuração inseguros em produção | Média | Alto | Validação de env, CORS restrito, HTTPS, rate limit, helmet. |
| R-07 | Admin inexistente com `role` já no token | Média | Médio | Middleware e rotas administrativas autorizadas/auditadas. |
| R-08 | Acervo legado com licenciamento incerto | Média | Alto | Não reutilizar sem comprovação de licença; D-13/D-24 exigem autorização, atribuição e retenção adequadas; preferir ativos próprios. |
| R-09 | Divergência de contratos entre cliente e servidor | Média | Médio | `shared/` + validação de esquemas + testes de contrato. |
| R-10 | Dependência de relógio do cliente em timers | Média | Médio | Servidor autoritativo e compensação de skew. |
| R-11 | Cobertura de testes limitada a unidade/API | Alta | Médio | Plano de E2E, integração e dispositivo real. |
| R-12 | Escopo excessivo sem fases/aceite | Alta | Alto | Gate de autorização e critérios por fase. |
| R-13 | Dados históricos imprecisos ou fontes não verificadas | Alta | Alto | Exigir fonte, status de confirmação, curadoria e revisão (D-13). |
| R-14 | Mutação de versão publicada/em execução e perda de integridade histórica | Média | Alto | Congelamento imutável, snapshot de referências, proibição de edição in-place e auditoria. |
| R-15 | Erros de fuso/DST e semântica ambígua de pausa | Alta | Alto | UTC + fuso IANA, decisões D-14/D-15/D-22, testes de virada e de relógio. |
| R-16 | Scheduler não recupera após reinício ou perde janelas | Média | Alto | Estado persistido, lease, reconciliação no startup, alertas e testes de recuperação. |
| R-17 | Duplicidade, entrega parcial ou estorno incorreto de recompensas | Média | Alto | Ledger transacional, idempotência, claim único, saga/compensação e testes de concorrência. |
| R-18 | Adapters de domínio ausentes ou incompatíveis | Alta | Alto | Implementar EVH após FASE 5 e contratos explícitos; feature flags e dependências por fase. |
| R-19 | Isolamento incorreto entre mundos e eventos simultâneos | Média | Alto | Escopo explícito por mundo, constraints, testes multi-mundo e autorização por contexto. |
| R-20 | Abuso administrativo, privilégio excessivo ou ausência de segregação | Média | Alto | Quatro papéis de D-20, permissões específicas para ações críticas, autenticação reforçada/MFA, revogação imediata, auditoria append-only e revisão periódica. |
| R-21 | Violação de direitos autorais, licença ou privacidade em mídia/fontes | Média | Alto | Licença/atribuição obrigatória, curadoria e retenção definida (D-13/D-24). |
| R-22 | Referências órfãs por mudanças de catálogo | Média | Médio | Snapshot de versão, validação de integridade e política de desativação sem quebra histórica. |
| R-23 | Progresso adulterado ou abuso de APIs de participação | Média | Alto | Progresso derivado de eventos de domínio no servidor, limites, validação e detecção de anomalias. |
| R-24 | Retenção/privacidade inadequada de histórico e auditoria | Média | Médio | Política de retenção, minimização, acesso auditado e anonimização conforme D-24. |

## 16. Decisões de produto e decisões EVH

### 16.1 Decisões de produto aprovadas (`D-01` a `D-12`)

`APROVADA` — Decisões registradas como aprovadas pelo responsável em 2026-12-23. A tabela rastreia os sistemas e fases impactados; o conteúdo integral aprovado está na seção 16.1.1. A aprovação formaliza escolhas de produto, não fixa parâmetros deixados configuráveis, não altera a classificação de evidência (`CONFIRMADO`/`INFERIDO`/`PROPOSTO`/`DESCONHECIDO`) nem autoriza implementação ou o início da FASE 1.

| ID | Tema | Sistemas/Fases impactados | Status |
|---|---|---|---|
| D-01 | Mundo Normal e Mundo Antigo | WORLD-001/002, FASE 2/9/10 | APROVADA |
| D-02 | Outros mundos e desbloqueios | WORLD-003, FASE 2/9/10, EVH multi-mundo | APROVADA |
| D-03 | Transferências entre mundos | WORLD-004, FASE 9/10, EVH-WLD | APROVADA |
| D-04 | Batalhas, arenas e ligas | BATTLE-001, FASE 7, adapter EVH | APROVADA |
| D-05 | Catálogo de dragões | DRAGON-001, FASE 3, adapter EVH | APROVADA |
| D-06 | Reprodução, incubação e evolução | BREED-001/002/003, FASE 4, adapter EVH | APROVADA |
| D-07 | Economia e inventário | INV-001, ECON-001, CARD-001, FASE 5, EVH-RWD | APROVADA |
| D-08 | Social, amizades e privacidade | SOCIAL-001, FASE 6, adapter social EVH | APROVADA |
| D-09 | Eventos, missões e atividades especiais | EVENT-001, FASE 8A/8B, EVH-SCH/PAR/ADM | APROVADA |
| D-10 | Construções, habitats e expansão das ilhas | ISLAND-001, FASE 2, adapter EVH | APROVADA |
| D-11 | Progressão, experiência e conquistas | DRAGON-002, PLAYER-001, FASE 3, EVH-RWD | APROVADA |
| D-12 | Administração, configurações e controle geral | ADMIN-001, FASE 1/8A, EVH-ADM | APROVADA |

#### 16.1.1 Detalhamento das decisões aprovadas (`D-01` a `D-12`)

`APROVADA` — O texto abaixo registra integralmente as escolhas de produto aprovadas. Valores, probabilidades, preços, tempos, limites, fórmulas e catálogos específicos não fixados permanecem configuráveis e não podem ser inventados como regras oficiais.

##### D-01 — Mundo Normal e Mundo Antigo

- O Mundo Normal é o mundo principal e inicial, com ilhas, habitats, edifícios, fazendas, dragões, recursos e progressão por níveis, integrando reprodução, alimentação, treinamento, batalhas e eventos.
- O Mundo Antigo é um mundo independente na mesma conta, com dragões, habitats, construções, recursos e regras próprios, conteúdos, desafios e atividades exclusivos, alternância entre mundos, coleção que pode exibir dragões de ambos os mundos e eventos que podem ocorrer em um ou em ambos, respeitando a compatibilidade de cada mundo.
- Não existe transferência automática entre mundos; qualquer compartilhamento ou transferência exige regra explícita.
- Conta, autenticação e perfil geral podem ser compartilhados; dados e regras de cada mundo permanecem separados.
- O backend valida todas as operações entre mundos.

##### D-02 — Outros mundos e desbloqueios

- A arquitetura deve ser extensível para novos mundos sem reconstruir o sistema.
- Cada mundo pode ter ilhas, habitats, dragões, edifícios, recursos e desafios próprios.
- O desbloqueio pode ocorrer por nível, missões, conquistas, itens ou requisitos especiais, configuráveis administrativamente.
- Cada mundo pode ter progressão própria; algumas informações podem ser compartilhadas pela conta conforme regras definidas.
- Novos mundos não podem quebrar os existentes; estados possíveis incluem `ativo`, `bloqueado`, `temporariamente indisponível` e `futuro`.

##### D-03 — Transferências entre mundos

- Registrar o mundo de origem de cada dragão.
- Transferências livres e irrestritas são proibidas; a compatibilidade entre mundos é configurável e pode exigir nível, missão, item ou desbloqueio.
- Recursos exclusivos de um mundo permanecem exclusivos, salvo conversão ou transferência explicitamente prevista.
- O servidor valida e registra toda transferência, impedindo duplicação, perda e transferências inválidas simultâneas.
- Eventos podem conceder dragões ou recursos específicos de determinados mundos.

##### D-04 — Batalhas, arenas e ligas

- O sistema pode incluir batalhas PvE e PvP, arenas, ligas, torneios e desafios.
- O tamanho da equipe pode variar conforme o modo; atributos, elementos, habilidades, raridade e nível podem influenciar o resultado.
- Elementos podem ter vantagens e desvantagens entre si; recompensas podem variar por vitória, participação, classificação e conquistas.
- O matchmaking deve ser configurável para reduzir desequilíbrios; o servidor valida ações, resultados e recompensas.
- Batalhas podem ocorrer em mundos ou eventos específicos; fórmulas, valores e critérios detalhados permanecem configuráveis.

##### D-05 — Catálogo de dragões

- O catálogo é centralizado por mundo; cada espécie possui identificador único, nome, elementos, raridade, classe, descrição e aparência.
- Vida, dano e defesa são evolutivos conforme o nível; dragões podem ser únicos ou ter múltiplos elementos; raridades e categorias são configuráveis.
- O sistema registra origem, forma de obtenção, reprodução e disponibilidade; novos dragões podem ser adicionados sem alterar os existentes.
- A enciclopédia do jogador registra dragões descobertos e não descobertos; estatísticas oficiais do Dragon City sem fonte confiável permanecem propostas e nunca fatos confirmados.

##### D-06 — Reprodução, incubação e evolução

- A reprodução considera compatibilidade entre dragões, elementos, raridade, classe e mundo.
- Podem existir receitas conhecidas e resultados probabilísticos; probabilidades e tempos de incubação são configuráveis.
- Evolução depende de nível, experiência, recursos e requisitos; pode incluir evoluções de raridade ou formas especiais quando definidas para a espécie.
- Acelerações podem consumir recursos, respeitando limites configuráveis; o sistema impede reproduções simultâneas inválidas e duplicação de ovos ou dragões.
- O servidor controla tempo, resultados, probabilidades e recompensas; o histórico é preservado; valores sem fonte confiável ficam `PROPOSTOS`.

##### D-07 — Economia e inventário

- Recursos incluem ouro, comida, gemas e moedas especiais, além de recursos exclusivos de mundos.
- Fontes incluem produção por edifícios, habitats, fazendas e atividades; a loja pode oferecer dragões, ovos, construções, decorações e itens.
- Cartas, fragmentos e coleções podem integrar o sistema; itens podem ser evolutíveis, trocáveis ou combináveis conforme regras.
- O inventário possui categorias, quantidades, limites e histórico; recompensas podem vir de missões, batalhas, eventos e conquistas.
- O sistema protege contra duplicação, inflação e manipulação; preços, estoques, limites e disponibilidade são configuráveis; movimentações são auditáveis e o balanceamento considera mundos e exclusividade.

##### D-08 — Social, amizades e privacidade

- Jogadores podem adicionar, remover e bloquear amigos, visitar ilhas e enviar presentes com limites configuráveis.
- Podem existir alianças ou equipes com membros, funções e permissões, conversas/mensagens quando habilitadas e atividades cooperativas.
- Perfis, conquistas e informações públicas seguem regras de privacidade para perfil, presença e interações.
- O sistema deve oferecer denúncias, bloqueios e moderação, proteger dados pessoais e impedir acesso não autorizado.
- Operações sociais importantes são auditáveis; cada funcionalidade pode ser habilitada ou desabilitada por configuração administrativa.

##### D-09 — Eventos, missões e atividades especiais

- Podem existir missões diárias, semanais, permanentes e especiais, além de eventos temporários com início, duração e encerramento configuráveis.
- Objetivos podem ser individuais, cooperativos e competitivos; recompensas podem variar por progresso, conclusão, participação e classificação.
- Eventos podem ocorrer em mundos específicos ou ser integrados; calendário e notificações são previstos.
- Requisitos são configuráveis; o progresso é persistente e recuperável após fechamento ou perda de conexão, com histórico de eventos e recompensas.
- O painel administrativo permite criar, editar, programar, pausar, retomar e encerrar eventos, com proteção contra duplicação; disponibilidade, dificuldade, metas e regras são configuráveis sem alterar código.

##### D-10 — Construções, habitats e expansão das ilhas

- Jogadores podem construir, melhorar, mover e remover edifícios, com níveis, custos e tempos configuráveis.
- Habitats podem ser por elemento ou combinação, com capacidade ampliável; fazendas produzem alimentos e armazenamento e produção de recursos são previstos.
- Decorações têm função visual e podem conceder bônus quando aplicável; expansão ocorre por desbloqueios, níveis ou requisitos.
- Limites são configuráveis por mundo e ilha; estados incluem `construindo`, `concluído`, `melhorando` e `bloqueado`.
- O servidor valida compatibilidade entre dragões, habitats e mundos; o painel administrativo configura custos, tempos, requisitos e disponibilidade.

##### D-11 — Progressão, experiência e conquistas

- O jogador possui níveis e experiência, obtendo XP por atividades, missões, batalhas, construções e eventos.
- O progresso desbloqueia ilhas, mundos, edifícios e funcionalidades; conquistas podem ser comuns, raras, especiais e secretas.
- Conquistas e marcos concedem recompensas; títulos, medalhas e registros são previstos.
- A progressão pode ser independente por mundo quando aplicável; o perfil exibe nível, XP, conquistas e estatísticas.
- Metas e requisitos são configuráveis; o histórico de evolução e conquistas é preservado; o sistema protege contra XP e recompensas duplicados ou manipulados e permite adicionar níveis e conquistas sem reconstruir o sistema.

##### D-12 — Administração, configurações e controle geral

- Painel administrativo separado para gerenciar contas, perfis e permissões.
- Criação, edição, bloqueio e desbloqueio de conteúdos; gerenciamento de dragões, mundos, ilhas, edifícios e habitats.
- Controle de economia, preços, recursos e recompensas; gerenciamento de eventos, missões e competições.
- Configuração de batalhas, regras e balanceamento; consulta de atividades, registros e auditoria.
- Ferramentas de correção de jogadores exigem justificativa e histórico; controle de manutenção, disponibilidade e versões.
- Permissões administrativas são definidas por função; configurações são ajustáveis sem editar código-fonte.

### 16.2 Matriz das decisões EVH aprovadas (`D-13` a `D-24`)

`APROVADA` — Decisões registradas como aprovadas pelo responsável em 2026-12-23. O resumo abaixo orienta a leitura; o conteúdo integral aprovado, com todas as regras, está na seção 19.14. A aprovação não altera o status `PROPOSTO` do EVH nem autoriza implementação ou o início da FASE 1.

| ID | Tema | Decisão aprovada (resumo) | Status |
|---|---|---|---|
| D-13 | Fontes históricas e licenciamento | Registrar fontes e evidências de cada evento e classificar cada informação como confirmada, inferida, proposta ou desconhecida; usar material protegido somente com autorização ou licença adequada; permitir cadastro manual sem documentação histórica completa desde que as incertezas sejam identificadas; preservar histórico de versões em toda alteração. | APROVADA |
| D-14 | Pausa e retomada | Administrador pode pausar qualquer evento ativo, globalmente ou apenas para determinados jogadores; a pausa suspende progresso e contagem de tempo; a retomada continua do ponto em que parou; registrar responsável, horário, motivo e horário de retomada. | APROVADA |
| D-15 | Recuperação após queda | Persistir estados no banco; recuperar automaticamente após queda ou reinicialização; recalcular horários pelo tempo real decorrido; impedir duplicação de missões, progresso e recompensas; registrar falhas e recuperações; em inconsistência, colocar o evento em recuperação e bloquear recompensas até validação. | APROVADA |
| D-16 | Participação | Abrir eventos automaticamente para jogadores elegíveis; requisitos configuráveis (nível, mundo, quantidade de dragões e outros); persistir progresso individual; permitir entrada tardia se habilitada pelo administrador; permitir participação automática ou por inscrição. | APROVADA |
| D-17 | Tipos e distribuição de recompensas | Categorias: ouro, comida, gemas, moedas especiais, dragões, ovos, fragmentos, cartas, itens especiais, experiência, recursos específicos de cada mundo, construções, decorações e conteúdos desbloqueáveis; entrega validada pelo servidor, histórico auditável, prevenção de duplicidade, quantidade/limite/estoque/requisitos configuráveis, bloqueio de recompensa inexistente ou incompatível com o mundo do jogador e reconciliação sem duplicar prêmios. | APROVADA |
| D-18 | Resgate de recompensas | Permitir recompensas automáticas ou resgate manual; jogador visualiza recompensas disponíveis, resgatadas e expiradas; identificação única por jogador e evento; processamento pelo servidor em transação segura; cliques repetidos, reconexões e tentativas simultâneas não duplicam prêmios; registrar data, jogador, evento e resultado; administrador configura prazo e regras para recompensas não resgatadas. | APROVADA |
| D-19 | Ranking e classificação | Eventos podem ter ranking individual, por equipe ou nenhum; pontuação calculada e validada pelo servidor; critérios e desempate configuráveis; abrangência global, por mundo ou por grupo; jogador consulta posição e pontuação; impedir manipulação e auditar alterações administrativas; ao encerrar, fechar e preservar o ranking como histórico. | APROVADA |
| D-20 | Segurança e permissões administrativas | Níveis administrador principal, administrador de eventos, moderador e consulta; somente autorizados criam, editam, publicam, pausam ou encerram eventos; ações críticas têm permissões específicas; registrar ações em logs de auditoria; revogação imediata de acessos; autenticação reforçada para operações críticas, com possibilidade de MFA; backend valida todas as permissões, nunca apenas o frontend. | APROVADA |
| D-21 | Missões e eventos globais | Permitir eventos individuais, cooperativos e competitivos; missões diárias, semanais e específicas de evento; objetivos globais compartilhados pela comunidade; progresso contabilizado pelo servidor; metas coletivas configuráveis (inimigos, recursos); administrador configura metas, etapas, requisitos e recompensas; impedir contabilização duplicada. | APROVADA |
| D-22 | Fuso horário e horário de verão | Servidor armazena datas e horários em UTC; administrador escolhe o fuso de cada evento; jogador visualiza conforme o fuso de sua experiência; tratar DST quando aplicável; agendamentos, pausas, retomadas e encerramentos usam o relógio do servidor; reinicializações não alteram indevidamente horários programados. | APROVADA |
| D-23 | Funcionamento offline e sincronização | Permitir consulta offline de informações e progresso sincronizados; cliente pode armazenar localmente dados de eventos, missões e recompensas; ações dependentes de validação ficam pendentes até reconectar; servidor é autoridade para pontuação, conclusão, elegibilidade e entrega; sincronização idempotente; jogador recebe confirmação quando ações pendentes forem processadas; eventos com prazo seguem o relógio do servidor offline. | APROVADA |
| D-24 | Stack, privacidade e retenção | Manter Node.js, Express e SQLite no backend atual, integrados ao Expo/React Native; estruturar persistência para evolução futura; armazenar somente dados necessários; proteger dados dos jogadores e restringir acesso administrativo; definir conservação e exclusão conforme finalidade e obrigações legais; restringir registros de auditoria; permitir expansão/migração sem reconstruir todo o módulo. | APROVADA |

## 17. Dependências

`CONFIRMADO`

- Backend: `bcryptjs ^3.0.3`, `cors ^2.8.6`, `dotenv ^18.0.10`, `express ^5.3.0`, `jsonwebtoken ^9.0.3`; `node:sqlite` nativo do Node (ambiente auditado `v26.15.0`).
- Cliente: `expo ~58.1.4`, `react-native 0.88.2`, `react 19.3.0`, `expo-router ~58.1.1`, `expo-secure-store ~58.0.4`, `expo-splash-screen ~58.0.15`, `expo-symbols ~58.0.5`, `expo-web-browser ~58.1.0`, `react-native-reanimated 4.7.1`, `react-native-gesture-handler ~3.3.0`, `react-native-safe-area-context ~5.11.1`, `react-native-screens ~4.31.0`, `react-native-web ~0.21.4`.
- Desenvolvimento: `typescript ~6.0.3`, `eslint ^9.0.0`, `eslint-config-expo ~58.0.4`.
- Não há dependências de offline/sincronização, banco local, validação de esquema, rate limit, helmet ou testes E2E.

### 17.1 Dependências propostas para EVH (não instaladas)

`PROPOSTO` — O EVH deve ser implementado sobre capacidades existentes ou entregues nas fases anteriores, sem introduzir bibliotecas sem aprovação:

- **FASE 1:** autenticação/RBAC, auditoria append-only, validação de esquema, idempotência, envelopes de erro, migrations versionadas, scheduler persistente e backup/restore.
- **FASE 2/5:** modelos de jogador, mundo, inventário/economia, catálogos e operações transacionais de recompensa.
- **FASE 3/4/5/6/7:** adapters de dragões, ovos, cartas/fragmentos, itens, construções, recursos de mundo, sociais e batalhas/ranking.
- **FASE 9:** outros mundos e regras de elegibilidade multi-mundo.
- **Stack:** banco relacional já usado pelo servidor (`node:sqlite`), migrations do projeto, API HTTP existente e contrato compartilhado; qualquer biblioteca nova de scheduler, validação, UI admin ou datas deve ser aprovada na FASE 1/8A. Fuso deve usar base IANA/UTC com biblioteca compatível ou `Intl` do runtime, conforme avaliação de ambiente.
- **Decisões:** D-01 a D-24 estão aprovadas e orientam o desenho do produto e do EVH; a implementação continua condicionada à autorização explícita da FASE 1. Parâmetros não fixados no registro (valores, prazos, limites, fórmulas, retenção e políticas de conflito) permanecem configuráveis e documentados, sem inventar regras oficiais.

## 18. Histórico

| Data | Evento |
|---|---|
| 2026-12-21 | Backups e catálogo de assets gerados (arquivos existentes no repositório). |
| 2026-12-23 | Auditoria FASE 0 concluída; 59 testes, typecheck e lint aprovados; banco real preservado; documentos criados. |
| 2026-12-23 | Complemento documental EVH (versão 1.1, seção 19 e adendo P) concluído como `PROPOSTO`; nenhum código, banco, migration, dependência ou configuração alterado. |
| 2026-12-23 | Versão 1.2: decisões `D-13` a `D-24` registradas como `APROVADAS`; EVH permanece `PROPOSTO`, não implementado, e a FASE 1 continua dependente de autorização explícita; nenhum código, banco, migration, dependência ou configuração alterado. |
| 2026-12-23 | Versão 1.3: decisões de produto `D-01` a `D-12` registradas como `APROVADAS` na seção 16.1; `D-13` a `D-24` preservadas; parâmetros não fixados permanecem configuráveis; EVH segue `PROPOSTO`; nenhuma implementação ou FASE 1 autorizada e nenhum código, banco, migration, dependência ou configuração alterado. |

## 19. Complemento EVH — Gerenciamento de Eventos Históricos e Reprises

`PROPOSTO` — Esta seção especifica exclusivamente em documentação o módulo EVH. Nenhuma tabela, migration, rota, tela, biblioteca ou dependência foi criada. O EVH recupera eventos históricos do jogo, organiza edições e versões imutáveis, permite reprises independentes com agenda e ciclo de vida controlados, registra participação/progresso no servidor e entrega recompensas de forma transacional e auditável, respeitando os mundos e os demais domínios do Dragon One.

### 19.1 Escopo, princípios, atores e situação

- **Escopo incluído:** biblioteca histórica pesquisável com fontes e mídia autorizada; criação/edição/duplicação e versionamento imutável; reprises independentes; agenda/publicação/pausa/retomada/encerramento/cancelamento; participação, progresso, resgate de recompensas e histórico; integração com todas as categorias de recompensa aprovadas em D-17 e com todos os mundos; ranking opcional conforme D-19 e relação com missões/eventos globais conforme D-21; painel administrativo completo; APIs, persistência, segurança, testes, riscos e decisões.
- **Fora do escopo desta seção:** implementar código, fixar valores, catálogos, fórmulas ou limites específicos das decisões D-01 a D-12 (que permanecem configuráveis conforme os registros aprovados), adquirir licenças de mídia, definir fórmulas específicas de pontuação/desempate ou matchmaking (D-04 fixa apenas as regras gerais e o ranking opcional segue D-19), alterar a autenticação existente ou substituir os sistemas de missões/eventos globais (a relação é D-21).
- **Princípios:** verdade histórica verificável e classificada; imutabilidade do que foi publicado/executado; servidor autoritativo; idempotência e transacionalidade; menor privilégio e auditoria; isolamento entre mundos; compatibilidade com APIs atuais; nenhuma regra oficial inventada.
- **Atores e papéis:** níveis administrativos aprovados em D-20 — `administrador principal`, `administrador de eventos`, `moderador` e `consulta` —, com permissões específicas, segregação de funções, autenticação reforçada para operações críticas (com possibilidade de MFA), revogação imediata e logs de auditoria. Atividades curatoriais/editoriais descritas neste complemento (fontes, mídia, rascunhos, publicação, agenda/execuções, suporte/participantes e auditoria) são funções técnicas propostas a distribuir entre esses papéis, sem criar níveis oficiais adicionais; o jogador consulta, participa, progride e resgata conforme as regras.
- **Situação:** `CONFIRMADO` — nenhum artefato EVH existe no repositório na auditoria FASE 0. `PROPOSTO` — todo o conteúdo desta seção.

### 19.2 Conceitos e terminologia

| Conceito | Definição proposta |
|---|---|
| Evento histórico | Registro canônico de um evento do jogo no passado, com narrativa, período, fontes, mídia autorizada e classificação de confirmação. Não é uma execução jogável. |
| Biblioteca histórica | Catálogo pesquisável de eventos históricos, revisões, fontes, mídia e linhagem de uso. |
| Edição | Conjunto versionável de conteúdo jogável derivado de um evento histórico (mundos, etapas, missões, objetivos, requisitos e recompensas). |
| Versão de edição | Fotografia imutável do conteúdo de uma edição, identificada por número e checksum. Rascunhos podem mudar; versões publicadas são congeladas. |
| Reprise / execução (`event_run`) | Instância jogável independente de uma versão publicada, com agenda, fuso, visibilidade, escopo de mundos e ciclo de vida próprios. |
| Participação | Vínculo de um jogador a uma reprise no escopo definido em D-16 (jogador/mundo), com estado e progresso próprios. |
| Progresso | Soma validada de eventos de domínio do servidor contra objetivos/missões da versão congelada, registrada em ledger idempotente. |
| Recompensa | Benefício configurado na versão e entregue por adapter do domínio competente após condição elegível. |
| Claim | Solicitação idempotente de entrega de uma recompensa elegível, com estado e recibo auditáveis. |
| Revisão histórica | Alteração versionada de um registro da biblioteca, preservando o histórico e a justificativa. |

### 19.3 Requisitos EVH

`PROPOSTO` — 103 requisitos únicos, agrupados por área. A coluna “Aceite” resume a verificação mínima; os testes rastreáveis estão na seção 19.12. Prioridade proposta: **Essencial** (bloqueia o núcleo) ou **Desejável** (pode ser entregue depois, sem descumprir o escopo final). Requisitos dependentes de decisões D-13..D-24 incorporam as escolhas aprovadas em 2026-12-23; requisitos que interagem com domínios de produto consideram as decisões D-01..D-12 aprovadas, e parâmetros deixados configuráveis permanecem parametrizáveis e ligados à decisão indicada.

#### 19.3.1 Biblioteca histórica — `EVH-LIB` (10)

| ID | Requisito | Aceite | Prioridade |
|---|---|---|---|
| EVH-LIB-001 | Permitir cadastrar evento histórico com título, resumo, descrição, período histórico, categoria, tags, mundo(s) relacionado(s), estado de publicação e classificação de confirmação. | Registro criado, validado e consultável na biblioteca. | Essencial |
| EVH-LIB-002 | Permitir pesquisar e filtrar a biblioteca por texto, período, categoria, tag, mundo, estado e nível de confirmação, com paginação determinística. | Combinação de filtros retorna resultados corretos e paginados. | Essencial |
| EVH-LIB-003 | Permitir registrar fontes/evidências do evento (tipo, referência/URL, título, data, confiabilidade, observação e responsável pela verificação). | Fontes persistidas, vinculadas ao evento/revisão e exibidas na consulta. | Essencial |
| EVH-LIB-004 | Permitir associar mídia somente com origem, licença/direito de uso, crédito, tipo e checksum registrados; mídia sem autorização não pode ser publicada. | Publicação bloqueada quando licença/crédito obrigatórios estiverem ausentes. | Essencial |
| EVH-LIB-005 | Exibir e preservar a classificação `CONFIRMADO`, `INFERIDO`, `PROPOSTO` ou `DESCONHECIDO` de cada informação histórica, sem apresentar inferência como fato. | UI/API exibem a classificação e a fonte correspondente. | Essencial |
| EVH-LIB-006 | Versionar revisões do evento histórico com autor, data, motivo e diferenças; restaurar uma revisão anterior deve gerar nova revisão, nunca sobrescrever o histórico. | Histórico completo e restauração não destrutiva verificados. | Essencial |
| EVH-LIB-007 | Impedir exclusão destrutiva de evento histórico referenciado por edição, versão ou execução; permitir arquivamento/inativação preservando o histórico. | Exclusão bloqueada e arquivamento mantém referências legíveis. | Essencial |
| EVH-LIB-008 | Permitir categorizar/tagizar eventos e relacioná-los a um ou mais mundos sem alterar registros históricos já revisados. | Associações persistidas e isoladas por revisão. | Essencial |
| EVH-LIB-009 | Exibir linhagem de uso do evento histórico: edições, versões, reprises e estados em que aparece. | Consulta de linhagem lista referências autorizadas e atuais. | Desejável |
| EVH-LIB-010 | Permitir importar/exportar registros da biblioteca em formato estruturado validado, com relatório de erros e sem aplicar importação parcial inválida. | Importação válida cria revisões; inválida é rejeitada com diagnóstico. | Desejável |

#### 19.3.2 Edições e versões — `EVH-EDT` (10)

| ID | Requisito | Aceite | Prioridade |
|---|---|---|---|
| EVH-EDT-001 | Permitir criar edição em rascunho vinculada a um evento histórico, com código único, nome, descrição, visibilidade e responsável. | Rascunho criado sem afetar eventos publicados. | Essencial |
| EVH-EDT-002 | Permitir duplicar edição ou versão como novo rascunho, registrando a origem e sem copiar participações, progresso, claims ou agenda da origem. | Cópia isolada criada com linhagem e sem dados operacionais. | Essencial |
| EVH-EDT-003 | Permitir editar no rascunho metadados, mundos, etapas, missões, objetivos, requisitos, limites e recompensas. | Alterações persistem somente em rascunho e são refletidas na validação. | Essencial |
| EVH-EDT-004 | Validar a versão antes de publicar: referências existentes, pelo menos uma etapa/missão/objetivo aplicável, janela coerente, recompensas válidas, mundos permitidos e limites dentro do permitido. | Publicação é bloqueada com erros acionáveis quando a validação falha. | Essencial |
| EVH-EDT-005 | Publicar versão congelando um snapshot imutável com número, checksum, autor, data e conteúdo completo; qualquer alteração posterior exige nova versão. | Tentativa de editar versão publicada é rejeitada; snapshot permanece idêntico. | Essencial |
| EVH-EDT-006 | Permitir criar nova versão somente a partir de versão publicada ou arquivada, gerando novo rascunho com número incrementado e referência à origem. | Nova versão é criada sem modificar a anterior. | Essencial |
| EVH-EDT-007 | Permitir comparar duas versões da mesma edição, exibindo diferenças de metadados, mundos, etapas, objetivos, requisitos e recompensas; publicar ou executar não altera o diff histórico. | Diff determinístico e legível para versões selecionadas. | Desejável |
| EVH-EDT-008 | Permitir arquivar/desativar edição ou versão sem apagar versões históricas, execuções, participações, claims ou auditoria; versão usada por reprise ativa permanece congelada. | Arquivamento não remove dados e preserva execuções históricas. | Essencial |
| EVH-EDT-009 | Controlar o ciclo da edição/versão (`draft`, `published`, `archived`) com transições permitidas e auditadas; versão arquivada não pode ser publicada novamente in-place. | Transições inválidas rejeitadas com código de domínio. | Essencial |
| EVH-EDT-010 | Aplicar autorização e concorrência otimista em edição/publicação, rejeitando gravação baseada em versão desatualizada. | Duas edições concorrentes: apenas uma confirma; conflito retorna erro estável. | Essencial |

#### 19.3.3 Reprises independentes — `EVH-REP` (8)

| ID | Requisito | Aceite | Prioridade |
|---|---|---|---|
| EVH-REP-001 | Permitir criar reprise referenciando uma versão publicada, com código/nome próprios, agenda, fuso, visibilidade e escopo de mundos, sem alterar o conteúdo congelado. | Reprise criada e conteúdo exibido é idêntico ao snapshot referenciado. | Essencial |
| EVH-REP-002 | Permitir múltiplas reprises simultâneas do mesmo evento/versão, independentes em agenda, estado, participantes, progresso e claims. | Execuções simultâneas não compartilham nem colidem estado operacional. | Essencial |
| EVH-REP-003 | Permitir configurar metadados operacionais da reprise (título exibido, descrição curta, visibilidade e prioridade de exibição) sem modificar o conteúdo versionado; qualquer mudança de conteúdo exige nova versão. | Metadados operacionais persistem e snapshot da versão permanece inalterado. | Essencial |
| EVH-REP-004 | Exigir janela de execução com início e fim em UTC e fuso IANA de referência, validada conforme D-22. | Janela inválida ou ambígua é rejeitada ou exige escolha explícita documentada. | Essencial |
| EVH-REP-005 | Controlar a reprise por transições persistidas e auditadas: iniciar, pausar, retomar, encerrar e cancelar, conforme D-14. | Apenas transições permitidas ocorrem; estado é consultável após reinício. | Essencial |
| EVH-REP-006 | Permitir duplicar/clonar reprise para nova execução preservando versão e configuração de agenda/escopo, sem copiar participações/progresso/claims. | Nova reprise criada sem dados de jogadores da origem. | Essencial |
| EVH-REP-007 | Encerrar ou cancelar preserva participações, progresso, claims, recompensas entregues e auditoria, registrando motivo e ator; cancelamento não apaga histórico. | Histórico permanece consultável e imutável após estado terminal. | Essencial |
| EVH-REP-008 | Aplicar elegibilidade e visibilidade por jogador/conta/mundo conforme D-16, impedindo entrada em reprise não elegível ou não visível. | Jogador inelegível recebe negação sem vazamento de dados sensíveis. | Essencial |

#### 19.3.4 Agenda, tempo e ciclo operacional — `EVH-SCH` (13)

| ID | Requisito | Aceite | Prioridade |
|---|---|---|---|
| EVH-SCH-001 | Armazenar todos os instantes em UTC e o fuso de referência em identificador IANA, exibindo ao operador o fuso selecionado e a conversão aplicada. | Persistência em UTC e exibição correta em fusos distintos. | Essencial |
| EVH-SCH-002 | Validar início anterior ao fim, duração mínima/máxima e horários locais inexistentes/ambíguos em mudança de horário (DST) conforme D-22. | Casos de DST resultam em aceite, rejeição ou escolha explícita documentada. | Essencial |
| EVH-SCH-003 | Persistir o agendamento de forma durável, de modo que reinício do servidor não perca janelas, estados ou transições pendentes. | Após reinício simulado, agenda é reconstruída do banco e continua correta. | Essencial |
| EVH-SCH-004 | Ativar automaticamente reprises agendadas no início e encerrá-las no fim, usando relógio do servidor. | Transições automáticas ocorrem dentro da tolerância definida e são auditadas. | Essencial |
| EVH-SCH-005 | Pausar reprise ativa registrando instante, ator, motivo e intervalo; definir em D-14 como pausa afeta progresso, timers e duração. | Pausa aplica a semântica aprovada e não aceita progresso incompatível. | Essencial |
| EVH-SCH-006 | Retomar reprise pausada registrando instante e ator, preservando estado/progresso e intervalo de pausa conforme D-14. | Retomada restaura apenas o que a decisão permite e mantém trilha de intervalos. | Essencial |
| EVH-SCH-007 | Permitir início manual somente de reprise em estado inicial válido, com permissão, justificativa e auditoria. | Início manual inválido é rejeitado; válido é auditado. | Essencial |
| EVH-SCH-008 | Permitir cancelamento com motivo, antes ou depois do início, conforme transição permitida; cancelamento é terminal e não apaga histórico. | Estado terminal, motivo e ator persistidos; novas transições rejeitadas. | Essencial |
| EVH-SCH-009 | Permitir encerramento antecipado com motivo e auditoria, conforme transição permitida; encerramento é terminal. | Encerramento altera estado uma única vez e preserva dados. | Essencial |
| EVH-SCH-010 | Tornar transições idempotentes e seguras sob concorrência: repetição da mesma chave não duplica efeito e duas transições conflitantes não podem vencer. | Testes concorrentes resultam em um único estado final consistente. | Essencial |
| EVH-SCH-011 | Reconciliar na inicialização e periodicamente transições perdidas durante indisponibilidade/downtime, aplicando D-15 e registrando decisão, sem executar duas vezes efeitos colaterais. | Janela perdida é tratada conforme política e gera trilha de reconciliação. | Essencial |
| EVH-SCH-012 | Exibir visão administrativa de calendário/lista com reprises agendadas, ativas, pausadas, encerradas e canceladas, filtros e próximas transições. | Visão reflete estado persistido e conversão de fuso do operador. | Essencial |
| EVH-SCH-013 | Detectar e alertar falhas de transição/agendamento, com retry com backoff, limite de tentativas e registro operacional sem perda de idempotência. | Falha simulada gera alerta, retry controlado e estado final ou pendência visível. | Essencial |

#### 19.3.5 Participação e progresso — `EVH-PAR` (11)

| ID | Requisito | Aceite | Prioridade |
|---|---|---|---|
| EVH-PAR-001 | Listar para o jogador somente reprises visíveis e elegíveis no mundo/contexto atual, com estado, janela convertida e participação resumida. | Lista não inclui eventos ocultos, inelegíveis ou de outro mundo não autorizado. | Essencial |
| EVH-PAR-002 | Permitir entrada/inscrição em reprise ativa, validando estado, elegibilidade, janela e duplicidade, de forma idempotente. | Retry da mesma entrada não cria segunda participação. | Essencial |
| EVH-PAR-003 | Garantir unicidade da participação conforme D-16, usando chave de escopo explícita (reprise, jogador, mundo quando aplicável). | Constraint e caso de uso impedem duplicidade no mesmo escopo. | Essencial |
| EVH-PAR-004 | Registrar progresso somente a partir de eventos de domínio validados no servidor, associando participação, missão/objetivo, quantidade e referência de origem. | Evento inválido, externo ao escopo ou não comprovado não altera progresso. | Essencial |
| EVH-PAR-005 | Manter ledger de progresso append-only/idempotente, com chave de deduplicação por origem, e projeção consultável do progresso acumulado. | Reenvio do mesmo evento não duplica; reconstrução da projeção confere com o ledger. | Essencial |
| EVH-PAR-006 | Calcular conclusão/percentual com base no snapshot da versão e no ledger, sem aceitar progresso, pontuação ou conclusão enviados pelo cliente. | Cliente adulterado não consegue concluir objetivo nem resgatar prêmio indevido. | Essencial |
| EVH-PAR-007 | Permitir resgate de recompensa somente quando objetivo/etapa/missão estiver concluído conforme snapshot e regra de claim, com idempotência e unicidade. | Claim repetido/concorrente entrega no máximo uma vez conforme configuração. | Essencial |
| EVH-PAR-008 | Permitir ao jogador consultar histórico de participações, progresso, recompensas e claims, respeitando retenção e privacidade. | Histórico próprio exibido com estados corretos e sem dados de terceiros. | Essencial |
| EVH-PAR-009 | Registrar estatísticas de participação/progresso/conclusão e oferecer ranking quando configurado, conforme D-19 aprovada: individual, por equipe ou inexistente; pontuação validada pelo servidor; critérios/desempate configuráveis; abrangência global, por mundo ou por grupo; consulta de posição; encerramento preservado como histórico. | Estatísticas conferem com ledger; ranking habilitado valida pontuação no servidor; quando configurado como inexistente, nenhum ranking público é criado. | Desejável |
| EVH-PAR-010 | Aplicar visibilidade e desbloqueio por mundo/estado da conta na listagem, detalhe e entrada, sem revelar detalhes de evento inacessível. | Acesso direto por ID a evento inelegível é negado de forma consistente. | Essencial |
| EVH-PAR-011 | Impedir nova participação após encerramento/cancelamento e preservar participação/progresso/claims existentes; trata pausa/retomada conforme D-14 e resgate pós-término conforme D-18. | Regras de janela e pós-término verificadas por testes de estado. | Essencial |

#### 19.3.6 Recompensas e integrações — `EVH-RWD` (18)

| ID | Requisito | Aceite | Prioridade |
|---|---|---|---|
| EVH-RWD-001 | Configurar e entregar recompensa de **item de inventário** por adapter transacional do domínio de inventário, com quantidade e limites validados. | Item creditado uma única vez e ledger/claim registram a entrega. | Essencial |
| EVH-RWD-002 | Configurar e entregar recompensa de **ouro** pelo domínio econômico, com valor não negativo e limites. | Saldo aumenta pelo valor exato e transação é auditada. | Essencial |
| EVH-RWD-003 | Configurar e entregar recompensa de **gemas** pelo domínio econômico, com valor não negativo e limites. | Saldo aumenta pelo valor exato e transação é auditada. | Essencial |
| EVH-RWD-004 | Configurar e entregar recompensa de **alimentos** pelo domínio econômico/inventário, com valor não negativo e limites. | Recurso creditado pelo valor exato com idempotência. | Essencial |
| EVH-RWD-005 | Configurar e entregar recompensa de **moedas especiais** pelo domínio econômico, distinguindo o tipo de moeda e seus limites. | Moeda correta creditada, sem confundir com ouro/gemas. | Essencial |
| EVH-RWD-006 | Configurar e entregar recompensa de **cartas** pelo domínio de cartas, respeitando catálogo, quantidade e limites. | Carta existente creditada e referenciada no recibo. | Essencial |
| EVH-RWD-007 | Configurar e entregar recompensa de **fragmentos** pelo domínio competente, respeitando tipo, quantidade e limites. | Fragmento correto creditado e auditado. | Essencial |
| EVH-RWD-008 | Configurar e entregar recompensa de **ovos** pelo domínio de reprodução/ovos, respeitando catálogo, quantidade, limites e destino permitido. | Ovo criado no destino válido e vinculado à origem. | Essencial |
| EVH-RWD-009 | Configurar e entregar recompensa de **dragões** pelo domínio de dragões, respeitando catálogo, quantidade, nível/raridade permitidos e destino permitido. | Dragão criado com atributos válidos e referência de origem. | Essencial |
| EVH-RWD-010 | Configurar e entregar recompensa de **experiência** (jogador, dragão ou entidade indicada) conforme alvo suportado, com quantidade e limites. | Experiência creditada no alvo correto, registrada em ledger. | Essencial |
| EVH-RWD-011 | Configurar e entregar recompensa de **itens especiais** pelo domínio de inventário/economia, com tipo, quantidade e limites. | Item especial creditado e recibo emitido. | Essencial |
| EVH-RWD-012 | Configurar e entregar recompensa de **construções** pelo domínio de mundos/construções, com tipo, nível, quantidade e destino permitido. | Construção creditada/atualizada conforme regra do domínio e auditada. | Essencial |
| EVH-RWD-013 | Configurar e entregar recompensa de **recursos dos mundos** pelo domínio de recursos de mundo, respeitando tipo, quantidade e mundo de destino. | Recurso creditado no mundo correto, sem cruzar escopo indevido. | Essencial |
| EVH-RWD-014 | Garantir claim idempotente e único sob concorrência, rejeitando duplicidade, condição incompleta, recompensa inexistente ou fora do escopo da participação. | Requisições repetidas/concorrentes não duplicam entrega. | Essencial |
| EVH-RWD-015 | Executar entrega de forma atômica quando o domínio permitir ou por saga com compensação/estorno quando houver múltiplos efeitos, evitando entrega parcial silenciosa. | Falha intermediária deixa estado `failed_retryable` ou compensado, nunca parcial sem registro. | Essencial |
| EVH-RWD-016 | Permitir configurar por objetivo/etapa/missão/versão limites, repetição, estoque, pré-requisitos, quantidade e política de estorno; validar contra D-17. | Configuração inválida bloqueia publicação; limites são aplicados no resgate. | Essencial |
| EVH-RWD-017 | Manter ledger e recibo de recompensas com estados `pending`, `processing`, `delivered`, `failed_retryable`, `failed_terminal` ou `compensated`, tentativas, transação de domínio e erro, em trilha auditável. | Cada mudança de estado é persistida e reconciliável com o domínio de origem. | Essencial |
| EVH-RWD-018 | Suportar resgate manual e/ou automático, expiração e notificação conforme D-18, sem conceder prêmio fora da política configurada. | Política selecionada é aplicada e registrada em teste de tempo. | Essencial |

#### 19.3.7 Escopo por mundo e multi-mundo — `EVH-WLD` (8)

| ID | Requisito | Aceite | Prioridade |
|---|---|---|---|
| EVH-WLD-001 | Associar cada versão de edição a um ou mais mundos permitidos, explicitando se o conteúdo é compartilhado ou específico de cada mundo. | Publicação registra mundos associados de forma validada e consultável. | Essencial |
| EVH-WLD-002 | Validar elegibilidade da reprise por mundo usando progresso/desbloqueio do jogador naquele mundo, sem presumir acesso por outro mundo. | Jogador sem requisito no mundo é considerado inelegível. | Essencial |
| EVH-WLD-003 | Isolar participação, progresso, claims e estatísticas pelo escopo de mundo definido em D-16, impedindo mistura indevida entre mundos. | Mesmo jogador em dois mundos mantém registros distintos e coerentes. | Essencial |
| EVH-WLD-004 | Suportar reprises simultâneas em Mundo Normal, Mundo Antigo e outros mundos, inclusive com janelas sobrepostas e conteúdos distintos. | Execuções concorrentes em mundos diferentes funcionam sem colisão. | Essencial |
| EVH-WLD-005 | Entregar recompensas de construção/recurso no mundo de destino correto, conforme escopo da participação e regras do domínio. | Recurso/construção aparece apenas no mundo autorizado. | Essencial |
| EVH-WLD-006 | Rejeitar referências a mundos inexistentes, não suportados ou não permitidos na configuração/publicação, sem corromper versões ou execuções. | Publicação/reprise com mundo inválido é bloqueada com erro de validação. | Essencial |
| EVH-WLD-007 | Expor ao jogador apenas eventos do mundo/contexto selecionado e negar acesso direto a evento de mundo não autorizado, sem vazamento de conteúdo. | Listagem e detalhe respeitam o contexto e a autorização. | Essencial |
| EVH-WLD-008 | Fornecer filtros e relatórios administrativos por mundo e impedir que alterações em um mundo afetem silenciosamente outro; regras de viagem/transferência seguem D-02/D-03. | Relatórios separam mundos e alterações ficam restritas ao escopo selecionado. | Desejável |

#### 19.3.8 Painel administrativo — `EVH-ADM` (16)

| ID | Requisito | Aceite | Prioridade |
|---|---|---|---|
| EVH-ADM-001 | Oferecer visão geral operacional com contadores/listas de reprises agendadas, ativas, pausadas, encerradas/canceladas, participações, falhas de transição e claims pendentes/falhosos. | Painel reflete dados persistidos e permite navegar ao detalhe. | Essencial |
| EVH-ADM-002 | Oferecer gestão da biblioteca: criar, consultar, pesquisar, filtrar, revisar, arquivar, gerenciar fontes e mídia autorizada. | Operações permitidas funcionam e ações não autorizadas são negadas. | Essencial |
| EVH-ADM-003 | Oferecer editor de edição/versão em rascunho com etapas, missões, objetivos, requisitos, recompensas, limites, mundos e ordem de exibição. | Conteúdo editado é salvo, recarregado e validado sem perda silenciosa. | Essencial |
| EVH-ADM-004 | Exibir validação clara antes da publicação, listando erros/avisos por campo/seção e impedindo publicar versão inválida. | Botão de publicação bloqueado/erro acionável conforme validação do servidor. | Essencial |
| EVH-ADM-005 | Permitir publicar versão, criar nova versão, comparar versões e restaurar conteúdo anterior como novo rascunho, com confirmação e sem editar versão congelada. | Publicação/versionamento/diff/restauração lógica comprovados na UI e API. | Essencial |
| EVH-ADM-006 | Oferecer calendário/agenda de reprises, com fuso do operador, conflitos/sobreposições visíveis, configuração de janela e criação/duplicação de reprise. | Agenda exibe conversão correta e conflitos sem impedir sobreposição permitida por D-16/D-22. | Essencial |
| EVH-ADM-007 | Permitir pausar, retomar, iniciar manualmente, encerrar e cancelar reprise com confirmação explícita, motivo e feedback do estado resultante. | Ações aplicam transições válidas e exibem erros de transição inválida. | Essencial |
| EVH-ADM-008 | Permitir consultar participantes de uma reprise com filtros (jogador, mundo, estado, progresso, conclusão) e ver progresso/claims sem expor dados além da permissão. | Lista paginada e detalhe conferem com servidor e respeitam RBAC. | Essencial |
| EVH-ADM-009 | Permitir intervenção autorizada em claim (retry, reconciliação ou compensação) com idempotência, motivo, auditoria e limites definidos em D-17. | Ação gera novo registro/estado sem duplicar entrega. | Desejável |
| EVH-ADM-010 | Disponibilizar consulta da trilha de auditoria EVH com filtros por ator, ação, entidade, data e correlação, somente para permissão de auditoria. | Registros sensíveis localizáveis e imutáveis na leitura. | Essencial |
| EVH-ADM-011 | Aplicar RBAC na interface e no servidor, ocultando/desabilitando ações sem permissão sem substituir a autorização da API; ações negadas são registradas. | Usuário sem permissão vê UI restrita e recebe 403 na chamada direta. | Essencial |
| EVH-ADM-012 | Permitir pré-visualizar uma versão/rascunho/reprise como jogador (sem criar participação real) e sinalizar claramente conteúdo não publicado. | Preview não altera dados de jogador nem estado operacional. | Desejável |
| EVH-ADM-013 | Permitir duplicar edição/reprise com indicação explícita de novo rascunho/nova execução e sem copiar progresso, claims ou agenda aplicável à origem. | Cópia isolada e linhagem visível. | Essencial |
| EVH-ADM-014 | Exibir fila/alertas operacionais de transições e entregas com estado, tentativas, último erro e ação permitida, sem exigir acesso direto ao banco. | Operador identifica e trata pendências dentro das permissões. | Essencial |
| EVH-ADM-015 | Permitir exportar/relatar eventos, participações, conclusões, claims e recompensas com filtros e controle de permissão, sem incluir segredos ou dados excessivos. | Exportação confere com servidor e respeita privacidade/retenção. | Desejável |
| EVH-ADM-016 | Tratar carregamento, erro, vazio, conflito de edição, timeout e perda de conexão com mensagens acionáveis, preservando alterações não salvas quando possível e bloqueando duplicidade de envio. | Estados de UI testados; conflito não sobrescreve dado alheio. | Essencial |

#### 19.3.9 APIs e contratos — `EVH-API` (3)

| ID | Requisito | Aceite | Prioridade |
|---|---|---|---|
| EVH-API-001 | Disponibilizar API administrativa REST documentada para biblioteca, fontes, mídia, edições, versões, validação, publicação, agenda, transições, participantes, claims e auditoria, com paginação, filtros, validação e erros estáveis. | Contrato compartilhado e testes de API cobrem operações administrativas. | Essencial |
| EVH-API-002 | Disponibilizar API do jogador para listar/detalhar eventos elegíveis, entrar, consultar participação/progresso, resgatar recompensa e consultar histórico, retornando `server_time` e estado autoritativo. | Fluxo completo do jogador funciona sem dados autoritativos do cliente. | Essencial |
| EVH-API-003 | Versionar contratos e exigir `Idempotency-Key` em operações de efeito (entrada, transições, claims, criação crítica) e `If-Match`/versão em edições, com erros de conflito e validação consistentes. | Repetição idempotente e conflito concorrente cobertos por contrato/teste. | Essencial |

#### 19.3.10 Segurança e auditoria — `EVH-SEC` (3)

| ID | Requisito | Aceite | Prioridade |
|---|---|---|---|
| EVH-SEC-001 | Aplicar os quatro papéis e permissões específicas de D-20 aprovada para biblioteca, edição, publicação, agenda, transições, claims e auditoria; somente autorizados criam/editam/publicam/pausam/encerram; ações críticas exigem permissões específicas e autenticação reforçada, com possibilidade de MFA; toda ação administrativa é auditada e a revogação de acesso é imediata. | Matriz de permissões testada; acessos negados no backend sem permissão; publicador não altera rascunho sem permissão; ação administrativa auditada e revogação aplicada imediatamente. | Essencial |
| EVH-SEC-002 | Auditar de forma append-only toda mutação relevante e ação sensível com ator, data/hora, entidade, antes/depois, motivo, correlação e resultado, sem registrar segredos. | Trilha consultável e imutável; operações críticas sempre geram evento. | Essencial |
| EVH-SEC-003 | Proteger APIs e painel contra abuso: validar entradas/limites, negar acesso não autorizado, aplicar rate limit, relógio/progresso server-authoritative, sanitização de conteúdo e proteção de sessão/CSRF aplicável. | Testes de autorização, adulteração, limites e abuso rejeitam ações indevidas. | Essencial |

#### 19.3.11 Sincronização, offline e recuperação — `EVH-SYNC` (3)

| ID | Requisito | Aceite | Prioridade |
|---|---|---|---|
| EVH-SYNC-001 | Publicar eventos de domínio/outbox para progresso, transições e recompensas com entrega pelo menos uma vez e consumidores idempotentes, reconciliando falhas. | Falha/retry de mensagem não duplica progresso nem recompensa. | Essencial |
| EVH-SYNC-002 | No cliente, permitir somente cache/leitura de lista e último estado conhecido com indicação de desatualização; entrada, progresso e resgate usam outbox idempotente ou confirmação do servidor, sem conceder prêmio localmente. | Modo offline não cria progresso/prêmio local e reconcilia corretamente ao reconectar. | Essencial |
| EVH-SYNC-003 | Usar `server_time`/compensação de skew, detectar mudança de relógio e recuperar após reinício/downtime sem duplicar transições, progresso ou claims; política offline segue D-23 aprovada, com cache local de dados sincronizados, ações pendentes reconciliadas de forma idempotente, servidor autoritativo e eventos com prazo pelo relógio do servidor. | Testes de skew, reinício e reconexão mantêm estado consistente e seguem o relógio do servidor offline. | Essencial |

### 19.4 Regras de negócio, ciclo de vida e versionamento

`PROPOSTO` — As regras abaixo descrevem invariantes técnicos e incorporam as decisões `D-13` a `D-24` aprovadas em 2026-12-23. Parâmetros que o registro deixou configuráveis (valores, prazos, limites, fórmulas, retenção e políticas de conflito) não podem ser codificados como constantes oficiais sem decisão específica.

- **Imutabilidade:** versão `published` é uma fotografia congelada. Editar conteúdo de versão publicada, mesmo por administrador, é proibido; correção cria novo rascunho/versão. Execuções apontam para a versão exata usada no início, e o conteúdo exibido/avaliado continua sendo o snapshot mesmo se a edição for arquivada.
- **Rascunho:** pode ser alterado repetidamente com versão otimista; publicar exige validação completa. Rascunhos nunca são visíveis ao jogador.
- **Referências:** etapas, missões, objetivos, requisitos e recompensas pertencem a uma versão. Alterações de catálogo vivo não reescrevem o snapshot; IDs estáveis + dados necessários à avaliação/entrega ficam registrados, e referências removidas no futuro devem seguir política de compatibilidade histórica.
- **Exclusão:** registros históricos, versões, execuções, participações, ledgers e auditoria não são apagados fisicamente por operação normal; usa-se arquivamento/inativação. Conservação e eventual exclusão seguem D-24 aprovada — apenas dados necessários, acesso restrito, finalidade e obrigações legais —, com prazos configuráveis.
- **Edição/versão:** `draft` → `published` → `archived`; `draft` → `archived`; `archived` não volta a `published` in-place. Uma nova versão nasce `draft` a partir de `published`/`archived` e incrementa o número.
- **Reprise:** cada execução referencia uma única versão publicada; duplicar ou reproduzir não altera a versão. Alteração de conteúdo jogável exige nova versão antes de criar a reprise.

| Estado proposto da execução | Significado | Transições permitidas propostas |
|---|---|---|
| `scheduled` | Agendada para início automático | `active` (no início), `cancelled` (antes do início) |
| `ready_manual` | Criada para início manual | `active` (início manual autorizado), `cancelled` |
| `active` | Em andamento (não pausada) | `paused`, `ended`, `cancelled` |
| `paused` | Temporariamente suspensa | `active` (retomada), `ended`, `cancelled` |
| `ended` | Terminal por fim normal/antecipado | Nenhuma |
| `cancelled` | Terminal por cancelamento | Nenhuma |

- **Invariantes de transição:** toda transição valida estado atual, janela temporal, permissão, motivo quando exigido e versão otimista; grava registro próprio com chave de idempotência; efeitos colaterais (outbox/notificação) são emitidos na mesma transação lógica. Terminais não reabrem.
- **Pausa e retomada:** conforme D-14, o administrador pode pausar qualquer reprise ativa, globalmente ou apenas para jogadores determinados. A pausa suspende o progresso e a contagem de tempo; timers e prazo não avançam enquanto pausados, e a retomada continua do ponto em que parou, deslocando o prazo pelo tempo efetivamente suspenso. Registrar ator, início, motivo e horário de retomada, com intervalos persistidos e auditoria.
- **Downtime e recuperação:** conforme D-15, persistir o estado no banco, recuperar automaticamente após queda ou reinicialização, recalcular horários pelo tempo real decorrido e impedir duplicação de missões, progresso e recompensas. Ativações e encerramentos vencidos são reconciliados de forma determinística e auditada; registrar falhas e recuperações, e colocar a reprise em estado de recuperação que bloqueia recompensas até validação quando houver inconsistência.
- **Cancelamento x encerramento:** ambos preservam histórico e bloqueiam novas entradas; a política de resgate após término ou cancelamento é configurável conforme D-18 e deve ser explícita e uniforme, sem variar por caminho de código.

### 19.5 Agendamento, tempo, pausa e recuperação

`PROPOSTO`

1. **Entrada:** operador informa data/hora local + fuso IANA ou instante UTC; servidor persiste UTC, fuso de referência e janela (`starts_at_utc`, `ends_at_utc`), validando `starts_at_utc < ends_at_utc`.
2. **Conversão:** UTC é a autoridade para comparação; o fuso escolhido pelo administrador serve para exibição e interpretação da entrada, e o jogador visualiza no fuso de sua experiência conforme D-22 aprovada. Horários locais ambíguos/inexistentes em DST exigem tratamento explícito; a política de resolução (rejeitar, escolher offset ou exigir confirmação explícita) é configurável e testada, nunca conversão silenciosa.
3. **Criação:** o modo de início (automático ou manual) define estado inicial `scheduled` ou `ready_manual`. Alterações de agenda só são permitidas antes do início e conforme estado; depois, exigem cancelamento/nova reprise.
4. **Relógio:** comparações usam relógio do servidor, não o do cliente. Respostas ao jogador incluem `server_time` e o cliente compensa skew apenas para apresentação; isso nunca antecipa início/fim/conclusão no servidor.
5. **Execução durável:** o banco é a fonte de verdade. O scheduler consulta transições vencidas, adquire lock/lease da execução/transição, revalida estado e aplica compare-and-set; uma falha entre decisão e confirmação é recuperada por reconciliação idempotente.
6. **Recuperação:** ao iniciar e periodicamente, reconciliar `scheduled` cujo início passou, `active` cujo fim passou e transições pendentes conforme D-15 aprovada: recuperação automática, recálculo pelo tempo real decorrido, prevenção de duplicidade e registro de falhas/recuperações. Inconsistência coloca a reprise em recuperação e bloqueia recompensas até validação; nunca emitir duas vezes ativação, encerramento ou recompensa.
7. **Pausa:** conforme D-14 aprovada, ao pausar (globalmente ou para jogadores determinados) persistir o intervalo com início, ator/escopo e motivo; progresso e contagem de tempo ficam suspensos. O modelo mantém consistência entre servidor, UI e testes, com timers e prazos parados durante a pausa.
8. **Retomada:** validar estado `paused`, registrar o horário de retomada e continuar do ponto em que parou, deslocando o prazo pelo tempo efetivamente pausado. A transição é atômica e auditada; não pode permitir entrada em reprise terminal nem conceder tempo/progresso durante a pausa.
9. **Retry e alertas:** falhas de transição/entrega entram em fila com tentativas, backoff e limite; alertas operacionais mostram execução, erro e idade da pendência. Reprocessamento manual exige permissão e registra auditoria.
10. **Fuso do operador:** o painel pode exibir no fuso local do navegador, mas deve mostrar o fuso IANA da reprise e permitir conferir UTC para reduzir ambiguidade em campanhas globais.

### 19.6 Participação, progressão e escopo por mundo

`PROPOSTO`

- **Elegibilidade:** conforme D-16 aprovada, os eventos podem abrir automaticamente para jogadores elegíveis ou por inscrição, combinando estado da reprise (`active`, com pausa tratada por D-14), janela, visibilidade, mundo selecionado, desbloqueio/progresso do jogador e requisitos configuráveis da versão/reprise (nível, mundo, quantidade de dragões e outros). Requisitos e pré-requisitos permanecem configuração explícita (D-16/D-21), não constantes inventadas; entrada tardia só é permitida se habilitada pelo administrador.
- **Escopo:** a chave de participação reflete D-16 e os requisitos configurados da reprise, com progresso individual persistido no servidor. O modelo usa `scope_key` determinístico por reprise + jogador, acrescido de `world_id` quando a reprise/configuração for por mundo, com constraint única coerente; a escolha afeta unicidade, listagem, progresso, estatísticas e recompensas de mundo.
- **Entrada:** `join` valida tudo no servidor, cria participação e registros iniciais em transação, emite evento de domínio/outbox e retorna estado. Repetição idempotente retorna o mesmo resultado lógico, sem segunda linha.
- **Fontes de progresso:** somente eventos internos de domínio comprovados (ex.: construção concluída, dragão adquirido, batalha vencida, item produzido, visita realizada), com `player_id`, `world_id`, tipo, referência de origem, instante e payload validado. O cliente pode disparar ações de jogo, mas não declarar progresso.
- **Ledger:** cada evento de progresso possui `dedupe_key`/`source_event_id` único, delta não negativo (quando aplicável), missão/objetivo e timestamp do servidor. O ledger é append-only; projeções podem ser reconstruídas. Ajustes corretivos, se existirem, são lançamentos auditados e não edição destrutiva.
- **Avaliação:** objetivos podem ser cumulativos, booleanos ou baseados em janela/contagem, conforme tipo suportado pela versão. A conclusão é derivada do snapshot + ledger; o percentual é calculado no servidor e limitado a 100%. Tipos não suportados devem falhar na validação/publicação, não em runtime. Missões/eventos globais e metas coletivas seguem D-21 aprovada: progresso contabilizado pelo servidor, metas/etapas/requisitos/recompensas configuráveis e sem contabilização duplicada.
- **Concorrência:** registrar o mesmo evento duas vezes, duas origens concorrentes ou retry após timeout não duplicam delta. O claim lê o estado consolidado dentro da mesma transação/lock lógico e grava unicidade antes de chamar o adapter de recompensa.
- **Pós-término:** novas entradas são bloqueadas em `ended`/`cancelled`. Progresso já comprovado permanece consultável; o resgate após término segue prazo e regras configuradas em D-18, inclusive para recompensas não resgatadas. Pausa não apaga progresso.
- **Visibilidade:** listar/detalhar evento não elegível pode retornar negação ou versão resumida conforme requisitos de elegibilidade, mas nunca detalhes de conteúdo/recompensa de mundo não autorizado. Respostas devem evitar enumeração de IDs e dados de outros jogadores.
- **Ranking:** conforme D-19 aprovada, o evento pode ter ranking individual, por equipe ou nenhum. Pontuação é calculada e validada pelo servidor; critérios e desempate são configuráveis; abrangência pode ser global, por mundo ou por grupo; o jogador consulta posição e pontuação. Impedir manipulação e auditar alterações administrativas; ao encerrar, fechar e preservar o ranking como histórico. Fórmulas, critérios e privacidade permanecem configuráveis, não constantes inventadas; estatísticas operacionais podem existir sem exposição competitiva.

### 19.7 Recompensas e integrações transacionais

`PROPOSTO` — Cada categoria de recompensa aprovada em D-17 é um contrato de domínio, não um crédito genérico no banco EVH. A versão congela `reward_type`, referência estável, quantidade, limites e parâmetros permitidos. A entrega ocorre por adapter do domínio proprietário, com chave de idempotência derivada do claim, histórico auditável e registro do recibo; o servidor valida a entrega, impede duplicidade, bloqueia recompensa inexistente ou incompatível com o mundo do jogador e reconcilia falhas sem duplicar prêmios.

| Tipo (`reward_type`) | Domínio proprietário proposto | Validações mínimas |
|---|---|---|
| `inventory_item` | Inventário | Item existente, quantidade > 0, limite/estoque, destino do jogador. |
| `gold` | Economia | Valor > 0, limite, ledger econômico, sem saldo negativo. |
| `gems` | Economia | Valor > 0, limite, ledger econômico. |
| `food` | Economia/inventário | Valor > 0, limite, recurso correto. |
| `special_currency` | Economia | Tipo de moeda válido, valor > 0, limite. |
| `card` | Cartas | Carta do catálogo, quantidade > 0, limite. |
| `fragment` | Cartas/fragmentos | Tipo de fragmento, quantidade > 0, limite. |
| `egg` | Reprodução/ovos | Ovo do catálogo, quantidade > 0, limite, destino permitido. |
| `dragon` | Dragões | Dragão do catálogo, quantidade > 0, nível/raridade permitidos, destino. |
| `experience` | Jogador/dragão conforme alvo | Alvo válido, quantidade > 0, limite. |
| `special_item` | Inventário/economia | Tipo válido, quantidade > 0, limite. |
| `building` | Mundos/construções | Tipo, nível, quantidade, mundo/destino permitido. |
| `world_resource` | Recursos dos mundos | Tipo, quantidade > 0, mundo de destino permitido. |

**Cobertura das categorias aprovadas em D-17:** o quadro acima é o mapeamento técnico inicial de 13 `reward_type` propostos. A lista aprovada inclui todas as categorias relacionadas na seção 19.14, entre elas `decorações` e `conteúdos desbloqueáveis`, que não possuem adapter/domínio proprietário explícito neste mapeamento inicial. A FASE 8B deve conferir a cobertura de cada categoria aprovada, criar adapter e contrato próprios para as que não tiverem domínio equivalente e registrar o mapeamento categoria → `reward_type`/adapter antes de habilitá-las; não se deve presumir que todas caibam nos 13 tipos iniciais.

**Fluxo de claim proposto:**

1. Jogador solicita resgate de recompensa/objetivo identificado; servidor verifica participação, escopo, versão, conclusão, limites, janela e política configurada conforme D-18 aprovada.
2. Em transação, cria/abre claim com chave única e estado `pending`/`processing`, usando `Idempotency-Key` e controle de concorrência. Se já entregue, retorna o recibo existente; se conflitante, retorna erro estável.
3. Executa o adapter. Quando o domínio permite a mesma transação, entrega e registra `delivered` atomicamente. Quando não permite, usa outbox/saga: claim `processing`, tentativa registrada, entrega idempotente no domínio e confirmação.
4. Em sucesso, persiste `delivered`, transação/recibo e emite evento. Em falha transitória, `failed_retryable` com backoff; em falha definitiva, `failed_terminal` com motivo; em efeitos parciais, executa compensação/estorno conforme D-17 aprovada e registra `compensated` ou pendência operacional.
5. Reprocessamento e intervenção administrativa são idempotentes, autorizados, auditados e nunca chamam o adapter sem chave estável. O recibo fica consultável pelo jogador e pela operação.

`PROPOSTO` — quantidades, repetição, estoque, validade, estorno, entrega automática versus manual, prazo de resgate e expiração de claims são parâmetros configuráveis conforme D-17/D-18 aprovadas; nenhum valor oficial foi presumido. O servidor valida a entrega, mantém histórico auditável e impede duplicidade.

### 19.8 Modelo de dados proposto (não implementado)

`PROPOSTO` — Extensão aditiva sobre o SQLite existente (`node:sqlite`), sem trocar o motor de banco nem presumir schema oficial de eventos. Nomes abaixo são lógicos; a migração da FASE 1/8 deve seguir as convenções e migrations já existentes no servidor.

| Tabela proposta | Finalidade | Chaves, relações e invariantes |
|---|---|---|
| `evh_library_entries` | Registro de um evento histórico na biblioteca. | `id`, `slug` único, título, descrição, categoria, status de curadoria, datas, ator; não apaga físico por rotina; mídia/fontes relacionados. |
| `evh_sources` | Fontes, referências e nível de confirmação de um registro histórico. | `id`, `library_entry_id`, tipo, referência, URL, status de confirmação, notas; acesso restrito quando contiver informação sensível. |
| `evh_media` | Mídia associada ao registro. | `id`, `library_entry_id`, tipo, referência de armazenamento, texto alternativo, origem, estado de licença/autorização, aprovador; mídia não aprovada não aparece ao jogador. |
| `evh_editions` | Identidade estável de uma edição conceitual do evento. | `id`, `library_entry_id`, chave/slug, nome, status, criador; agrupa versões ao longo do tempo. |
| `evh_edition_versions` | Snapshot versionado da edição. | `id`, `edition_id`, `version_number` único por edição, status `draft/published/archived`, `content_json`, `content_hash`, validação, origem da cópia, ator/data de publicação; publicação torna conteúdo imutável. |
| `evh_event_runs` | Reprise/execução concreta de uma versão publicada. | `id`, `edition_id`, `version_id`, nome exibido se aplicável, modo `automatic/manual`, estado, `timezone`, `starts_at_utc`, `ends_at_utc`, mundos-alvo congelados, ator/datas; referência obrigatória a versão `published`. |
| `evh_run_transitions` | Histórico append-only de transições de estado. | `id`, `run_id`, estado anterior/novo, motivo, ator, `occurred_at`, `idempotency_key` único, metadados; unique evita aplicar a mesma transição duas vezes. |
| `evh_run_pauses` | Intervalos de pausa para auditoria e cálculo. | `id`, `run_id`, início, fim opcional, motivo, ator; consistente com transições `paused`/`active`. |
| `evh_participations` | Participação de um jogador em uma reprise. | `id`, `run_id`, `player_id`, `world_id` quando aplicável, `scope_key` determinístico conforme D-16, estado, timestamps; unique `(run_id, player_id, scope_key)`. |
| `evh_progress_ledger` | Ledger append-only de progresso comprovado. | `id`, `participation_id`, tipo/origem do evento, `source_event_id`, `dedupe_key` único, objetivo/etapa, delta, instante, payload mínimo; nunca atualizado destrutivamente. |
| `evh_progress_projection` | Projeção consultável do progresso por objetivo. | `participation_id`, `objective_key`, valor acumulado, `completed_at`, versão; reconstruível a partir do ledger, não autoridade primária. |
| `evh_claims` | Solicitação de resgate de uma recompensa elegível. | `id`, `participation_id`, `reward_ref`, `claim_key` único, status agregado, idempotência, tentativas, datas; repetição e prazo configuráveis por D-17/D-18 aprovadas entram na composição de `claim_key`. |
| `evh_reward_grants` | Entrega individual de cada item de recompensa de um claim. | `id`, `claim_id`, `reward_index`, `reward_type`, referência/quantidade/destino congelados, status, `idempotency_key` único, referência transacional do domínio, erro, timestamps. |
| `evh_reward_attempts` | Histórico de tentativas de entrega/compensação. | `id`, `grant_id`, número da tentativa, início/fim, resultado, código/mensagem sanitizada, correlação; append-only. |
| `evh_outbox` | Eventos de domínio a publicar para consumidores e adapters. | `id`, tipo, agregado, `payload_json`, `dedupe_key` único, disponibilidade, tentativas, status, erro, publicado em; entrega pelo menos uma vez com consumo idempotente. |
| `evh_stats_daily` (opcional) | Agregados operacionais diários por reprise/mundo. | Chave composta, valores derivados do ledger/claims; pode ser reconstruída e nunca substitui dados primários. |

- **Snapshot da versão:** `content_json` contém etapas, missões, objetivos, requisitos, recompensas, textos e parâmetros permitidos, validado contra schema versionado e identificado por `content_hash`. Dados necessários à avaliação e ao recibo são copiados/referenciados de forma estável para a execução/claim, pois catálogos vivos podem mudar.
- **Constraints como última defesa:** unicidade de versão, transição, participação, dedupe de progresso, claim, grant e outbox deve existir no banco, além da validação na aplicação; operações concorrentes dependem de transação e compare-and-set.
- **Integridade referencial:** histórico não usa exclusão em cascata. Arquivamento é lógico. Referências a versões, execuções, participações, ledger, claims e auditoria usam restrição que preserve registros após arquivamento.
- **Auditoria e idempotência compartilhadas:** reutilizar os mecanismos gerais definidos na FASE 1 (trilha administrativa append-only, store de idempotência, RBAC, validação e correlação), sem duplicar infraestrutura. Registros EVH sensíveis seguem D-24 aprovada: armazenar apenas dados necessários, restringir acesso administrativo e à auditoria, e conservar/excluir conforme finalidade e lei.
- **Categorias de recompensa e evolução:** `evh_reward_grants` deve comportar todas as categorias aprovadas em D-17 e o mapeamento explícito categoria → `reward_type`/adapter. Decorações e conteúdos desbloqueáveis exigem contrato próprio na FASE 8B se não houver domínio proprietário equivalente; a persistência deve permanecer preparada para expansão/migração sem reconstruir o módulo, conforme D-24.

### 19.9 APIs, permissões e eventos de domínio propostos

`PROPOSTO` — Rotas abaixo estendem os prefixos já referenciados na seção 7.5. Todas exigem autenticação; as administrativas exigem permissão específica e as do jogador derivam o titular da sessão, nunca de `player_id` enviado pelo cliente.

**API administrativa proposta**

| Método e rota | Finalidade |
|---|---|
| `GET /api/admin/event-library` | Listar/pesquisar/filtrar biblioteca e status de curadoria. |
| `POST /api/admin/event-library` | Criar registro histórico com dados e fonte inicial. |
| `GET /api/admin/event-library/:entryId` | Detalhar registro, fontes, mídia e edições relacionadas. |
| `PATCH /api/admin/event-library/:entryId` | Editar metadados/curadoria; arquivar logicamente via ação explícita. |
| `POST /api/admin/event-library/:entryId/sources` | Adicionar/atualizar fonte e status de confirmação. |
| `POST /api/admin/event-library/:entryId/media` | Adicionar mídia; aprovação/rejeição de direitos exige permissão de curadoria. |
| `GET /api/admin/event-editions` e `POST /api/admin/event-editions` | Listar/criar edição vinculada a um registro histórico. |
| `GET /api/admin/event-editions/:editionId` e `PATCH /api/admin/event-editions/:editionId` | Detalhar/alterar metadados da edição; histórico de versões preservado. |
| `POST /api/admin/event-editions/:editionId/versions` | Criar novo rascunho, opcionalmente a partir de uma versão existente (`source_version_id`). |
| `GET /api/admin/event-versions/:versionId` e `PATCH /api/admin/event-versions/:versionId` | Obter/salvar rascunho; `published` e `archived` rejeitam alteração de conteúdo. |
| `POST /api/admin/event-versions/:versionId/validate` | Executar validação completa e retornar erros/avisos por seção/campo. |
| `POST /api/admin/event-versions/:versionId/publish` | Publicar versão validada, com controle otimista e auditoria. |
| `POST /api/admin/event-versions/:versionId/archive` | Arquivar versão sem apagar histórico. |
| `GET /api/admin/event-versions/:versionId/diff` | Comparar com `against_version_id` para revisão editorial. |
| `GET /api/admin/event-runs` e `POST /api/admin/event-runs` | Listar/agendar reprise a partir de versão publicada. |
| `GET /api/admin/event-runs/:runId` | Detalhar execução, versão, janela, pausas, estado e pendências. |
| `POST /api/admin/event-runs/:runId/start`, `/pause`, `/resume`, `/end`, `/cancel` | Solicitar transição de estado permitida, com motivo e idempotência. |
| `GET /api/admin/event-runs/:runId/participants` e `/claims` | Consultar participantes, progresso e claims com paginação/filtros. |
| `POST /api/admin/event-runs/:runId/claims/:claimId/retry` | Reprocessar entrega elegível sem duplicar, com motivo e auditoria. |
| `POST /api/admin/event-runs/:runId/claims/:claimId/reconcile` | Reconciliar/compensar claim conforme política e permissão. |
| `GET /api/admin/events/overview` e `/api/admin/events/audit` | Visão operacional e trilha de auditoria filtrável. |
| `GET /api/admin/events/export` | Exportação autorizada e minimizada de dados operacionais. |

**API do jogador proposta**

| Método e rota | Finalidade |
|---|---|
| `GET /api/events` | Listar reprises visíveis/elegíveis no contexto/mundo atual, com `server_time`, janela e participação. |
| `GET /api/events/:runId` | Detalhar evento acessível, etapas, objetivos, recompensas e estado da participação. |
| `POST /api/events/:runId/join` | Entrar em reprise ativa/elegível, idempotentemente. |
| `GET /api/events/:runId/participation` | Consultar progresso autoritativo e objetivos concluídos. |
| `POST /api/events/:runId/rewards/:rewardKey/claim` | Solicitar resgate de recompensa elegível; retorna recibo/estado, nunca concede no cliente. |
| `GET /api/events/history` e `GET /api/events/claims` | Consultar histórico de participações e recibos/estados de recompensa do próprio titular. |

- **Cabeçalhos e concorrência:** mutações de efeito exigem `Idempotency-Key`; edição concorrente usa `If-Match`/versão (ETag ou campo `revision`). Repetição da mesma chave com mesmo payload retorna o resultado lógico anterior; mesma chave com payload divergente retorna `IDEMPOTENCY_CONFLICT`.
- **Erros estáveis:** envelope `{ "error": { "code", "message", "fieldErrors"?, "correlationId" } }`, com códigos mínimos `VALIDATION_ERROR`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `VERSION_CONFLICT`, `INVALID_STATE`, `IDEMPOTENCY_CONFLICT`, `RATE_LIMITED` e `INTERNAL_ERROR`. Mensagens internas/stack traces não são expostos.
- **Paginação e filtros:** listas administrativas e históricos usam paginação limitada e filtros allowlist no servidor; consultas não aceitam ordenação/SQL arbitrários.
- **Permissões propostas:** `evh.library.read/write/archive`, `evh.edition.write/publish/archive`, `evh.run.read/schedule/transition`, `evh.participation.read`, `evh.claim.retry`, `evh.audit.read`, `evh.export`. A UI reflete essas permissões, mas a API/backend é a autoridade e valida todas as permissões. Conforme D-20 aprovada, os papéis de produto são administrador principal, administrador de eventos, moderador e consulta; somente autorizados criam/editam/publicam/pausam/encerram, ações críticas exigem permissões específicas, toda ação administrativa gera log de auditoria, a revogação de acesso é imediata e há autenticação reforçada com possibilidade de MFA. A distribuição das permissões propostas entre esses níveis (incluindo eventual dupla aprovação/step-up, se configurada) deve ser registrada na FASE 1, sem inventar autorizações além das aprovadas.

**Eventos de domínio propostos (via outbox):** `evh.version.published`, `evh.run.scheduled`, `evh.run.activated`, `evh.run.paused`, `evh.run.resumed`, `evh.run.ended`, `evh.run.cancelled`, `evh.participation.joined`, `evh.progress.recorded`, `evh.objective.completed`, `evh.claim.requested`, `evh.reward.delivered`, `evh.reward.failed` e `evh.claim.compensated`. Cada envelope contém `event_id`, `event_type`, `occurred_at`, `correlation_id`, identificadores do agregado e versão; sem segredos ou payload pessoal excessivo. Consumidores devem ser idempotentes por `event_id`/chave de negócio.

### 19.10 Painel administrativo e experiência do jogador

`PROPOSTO` — Reutilizar linguagem visual, componentes, roteamento e autenticação do cliente existente; se não houver shell administrativo, criar área protegida separada. Nenhum asset legado será usado sem autorização registrada em `evh_media`.

| Tela administrativa proposta | Conteúdo | Ações principais |
|---|---|---|
| Visão geral EVH | Indicadores de reprises por estado, participações, claims pendentes/falhosos, falhas de scheduler e alertas. | Filtrar, abrir detalhe, acessar pendências. |
| Biblioteca histórica | Lista pesquisável por nome, categoria, status de curadoria, fonte e período; detalhe com fontes e mídias. | Criar/editar/arquivar, registrar fonte, anexar e aprovar/rejeitar mídia conforme permissão. |
| Edições e versões | Lista de edições, histórico de versões, rascunho atual e comparação. | Criar rascunho, duplicar a partir de versão, comparar, validar, publicar, arquivar. |
| Editor de versão | Seções de etapas, missões, objetivos, requisitos, recompensas, limites, mundos e textos; validação inline. | Salvar rascunho com versão otimista, pré-visualizar, validar. |
| Validação e publicação | Erros/avisos bloqueantes e não bloqueantes por campo/seção, resumo do que será congelado. | Corrigir, confirmar publicação, registrar justificativa. |
| Agenda e reprises | Calendário/lista com fuso do operador, fuso da reprise, janela UTC, sobreposições e estado. | Agendar, criar início manual, duplicar execução, iniciar, pausar, retomar, encerrar, cancelar. |
| Detalhe da execução | Estado, versão exata, intervalos de pausa, transições, participantes, progresso, claims e falhas. | Filtrar participantes, abrir claim, repetir entrega elegível, reconciliar/compensar conforme permissão. |
| Auditoria e exportação | Consulta filtrável por ator, ação, entidade, período e correlação; exportações autorizadas. | Consultar, exportar com minimização de dados. |

| Tela/componente do jogador proposto | Conteúdo | Regras de UX |
|---|---|---|
| Hub de eventos | Eventos visíveis/elegíveis no mundo/contexto atual, com estado, janela no fuso do jogador e progresso resumido. | Não exibir conteúdo inelegível; indicar evento pausado, encerrado ou cancelado com clareza. |
| Detalhe do evento | História autorizada, etapas, objetivos, requisitos, recompensas e estado da participação. | `server_time` compensa apenas exibição; não prometer início/fim que o servidor não confirmou. |
| Participação e progresso | Progresso por objetivo/etapa, conclusão, próximos passos e estado de pausa. | Progresso somente do servidor; não somar eventos locais não confirmados. |
| Recompensas e recibos | Recompensas elegíveis, estado do claim, tentativa, sucesso/falha e possibilidade de retry quando permitida. | Nunca conceder/animar prêmio localmente antes da confirmação do servidor; evitar duplo clique com idempotência. |
| Histórico | Participações encerradas, resultados, claims e recibos do próprio jogador. | Respeitar retenção/privacidade; não expor dados de terceiros. |

- **Estados de interface:** carregamento, vazio, erro recuperável, erro de permissão, conflito de edição, timeout, offline/desatualizado e reprise em mudança de estado devem ser explícitos. Ações críticas pedem confirmação com consequência clara; conflitos preservam o rascunho e nunca sobrescrevem silenciosamente.
- **Acessibilidade e segurança de conteúdo:** navegação por teclado, foco visível, rótulos/descrições, contraste e texto alternativo em mídia; conteúdo histórico deve ser tratado como texto não confiável (sem HTML/script arbitrário), sanitizado na renderização e limitado por permissão.
- **Pré-visualização administrativa:** deve ser claramente marcada como não publicada e não criar participação, progresso ou claim reais. Feedback de publicação deve mostrar a nova versão/estado após confirmação do servidor, não apenas otimismo local.

### 19.11 Persistência, sincronização, segurança e operação

`PROPOSTO`

**Persistência e integridade**

- Reutilizar o SQLite e o acesso via `node:sqlite` já existentes, com migrations aditivas versionadas na FASE 1/8. Não está proposto novo banco, ORM ou biblioteca sem aprovação e registro prévio.
- Antes de cada migration, criar backup verificável do banco; testar restauração em cópia. Migrations devem ser determinísticas, registrar versão aplicada e não depender de alteração manual em produção.
- Transações devem ser curtas e não manter transação de banco aberta durante chamada de adapter/domínio externo. A consistência entre estado, claim e entrega usa outbox, estados `processing` e saga/compensação quando não houver transação única.
- Como SQLite possui um único escritor, operações concorrentes precisam de tratamento explícito de lock/ocupação, timeouts e retry limitado; índices e paginação evitam varreduras e respostas ilimitadas. O scheduler e o retry devem respeitar compare-and-set e idempotência.
- `content_hash` da versão publicada permite detectar divergência/corrupção entre snapshot e hash. Registros históricos e trilhas não são excluídos por rotina; retenção e eventual exclusão seguem D-24 aprovada (armazenar apenas dados necessários, restringir acesso, conservar/excluir conforme finalidade e lei), com prazos configuráveis em vez de presumidos.

**Sincronização e outbox**

- Mudanças críticas de estado e eventos correspondentes são gravadas na mesma transação local via `evh_outbox`; um dispatcher publica pelo menos uma vez com retry/backoff, e consumidores deduplicam por `event_id`/chave de negócio. Falhas persistentes tornam-se pendências visíveis, não perdem o evento.
- A API devolve `server_time` e estado autoritativo. Conforme D-23 aprovada, o jogador pode consultar informações e progresso já sincronizados, e o cliente pode armazenar localmente dados de eventos, missões e recompensas; a UI deve indicar desatualização e nunca calcular pontuação, conclusão, elegibilidade, recompensa ou janela oficial de forma independente.
- Mutações do jogador (entrada, eventuais ações de jogo e claim) usam `Idempotency-Key`; em reconexão, retry reenvia a mesma chave. Conforme D-23 aprovada, ações dependentes de validação podem ficar pendentes localmente até a reconexão e ser sincronizadas de forma idempotente, com confirmação ao jogador; o servidor permanece autoridade para pontuação, conclusão, elegibilidade e entrega, e eventos com prazo seguem o relógio do servidor mesmo offline. A fila offline deve ser limitada, reconciliada e incapaz de conceder progresso ou prêmio antes da confirmação do servidor.
- O progresso é derivado de eventos de domínio validados no servidor e persistido no ledger antes de refletir na projeção. Reenvio/duplicidade de evento torna-se no-op idempotente.

**Segurança**

- Manter a autenticação/sessão existente e aplicar autorização no servidor em cada rota e objeto, inclusive para recursos derivados de IDs (participação, claim, versão, reprise). Ocultar botão na UI não substitui `403`.
- Aplicar validação de entrada/schema, limites de tamanho/paginação, allowlist de filtros, rate limit nas rotas sensíveis e sanitização de texto/mídia histórica. Respostas de produção não expõem stack trace, SQL, segredos ou caminhos internos.
- Adotar proteção CSRF compatível com o mecanismo de sessão e cookies efetivamente usado; cabeçalhos de segurança e CORS restritivo conforme o servidor real. Revisar sessão de administrador, expiração, autenticação reforçada com possibilidade de MFA e revogação imediata de acesso conforme D-20 aprovada; ações críticas exigem permissões específicas e são auditadas.
- Segredos ficam em ambiente/configuração externa, nunca em documentação, fixtures, logs ou respostas. Mídia só é exibida após autorização registrada; armazenamento não aceita caminho/URL arbitrário controlado pelo usuário sem validação.
- Auditoria registra ator, ação, entidade, estado anterior/novo, motivo, data/hora, correlação e resultado, sem corpo integral de dados sensíveis. Acesso à auditoria é restrito e a trilha é append-only.

**Operação e observabilidade**

- Logs estruturados devem incluir `correlation_id`, tipo de operação e identificadores não sensíveis. Métricas propostas: atraso do scheduler, transições falhas/pendentes, reprises ativas/pausadas, claims pendentes/falhosos/em compensação, profundidade da outbox, latência e erro por adapter, conflitos de lock/escrita.
- Alertas operacionais para transição vencida não aplicada, crescimento de fila/outbox, claim em falha terminal, falha repetida de adapter e divergência de reconciliação. Runbook deve orientar diagnóstico, retry idempotente e comunicação sem intervenção manual destrutiva no banco.
- Se houver múltiplas instâncias do servidor, somente uma deve processar determinada transição por vez, via lock/lease no banco. Se houver uma única instância, a recuperação após reinício continua obrigatória.
- Antes de liberar EVH, executar verificação de backup/restauração, teste de reinício com reprises agendadas/ativas, smoke test dos adapters habilitados e revisão de permissões. A disponibilização gradual do módulo (feature flag operacional) pode ser definida na FASE 1, mas não é requisito implementado nesta FASE 0.

### 19.12 Testes planejados e rastreabilidade — `EVH-TST-001..030`

`PROPOSTO` — Nenhum teste EVH foi implementado ou executado nesta FASE 0. Os cenários abaixo são o plano mínimo; na implementação, cada requisito `EVH-*` deve ter ao menos um teste ou evidência de verificação associada, além de testes de regressão das suítes existentes.

| ID | Cenário planejado | Requisitos principais | Fase |
|---|---|---|---|
| EVH-TST-001 | Biblioteca: criar, pesquisar, filtrar, editar, arquivar, registrar fonte e aprovar/rejeitar mídia; negar mídia sem autorização. | EVH-LIB-001..010 | 8A |
| EVH-TST-002 | Edição e rascunho: criar, editar, duplicar, salvar com versão otimista e validar estrutura, mundos, objetivos e recompensas inválidas. | EVH-EDT-001..010, EVH-API-001 | 8A |
| EVH-TST-003 | Versionamento: publicar, bloquear edição de versão publicada, arquivar, comparar e criar novo rascunho a partir de versão anterior. | EVH-EDT-001..010, EVH-SEC-002 | 8A |
| EVH-TST-004 | Reprises: criar a partir de versão publicada, duplicar sem copiar progresso/claims, manter referência exata à versão e estados exibidos. | EVH-REP-001..008 | 8A |
| EVH-TST-005 | Tempo: UTC/IANA, DST inexistente/ambíguo, virada de dia/ano e operador em fuso diferente do evento. | EVH-SCH-001, 002, 012, EVH-API-002 | 8A |
| EVH-TST-006 | Scheduler e recuperação: início/fim automáticos, reinício do servidor, downtime, lock concorrente, retry e alerta de falha. | EVH-SCH-003..005, 011, 013, EVH-SYNC-003 | 8A |
| EVH-TST-007 | Pausa e retomada: intervalos persistidos, efeitos em timers/progresso, término durante pausa e permissões, conforme D-14. | EVH-SCH-005..006, EVH-PAR-011 | 8A |
| EVH-TST-008 | Transições: início manual, encerramento, cancelamento, idempotência, concorrência e preservação de histórico em terminais. | EVH-SCH-006..010, EVH-REP-002 | 8A |
| EVH-TST-009 | Elegibilidade e entrada: visibilidade por mundo/conta/janela, join idempotente, unicidade de participação e negação por ID direto. | EVH-REP-008, EVH-PAR-001..003, 010, EVH-WLD-002, 007 | 8A |
| EVH-TST-010 | Progresso autoritativo: evento válido, adulteração do cliente, evento inválido/fora de escopo, deduplicação e reconstrução da projeção. | EVH-PAR-004..006, EVH-SEC-003, EVH-SYNC-001 | 8A |
| EVH-TST-011 | Conclusão e claim: avaliação pelo snapshot + ledger, condição incompleta, limites, janela/pós-término e autorização. | EVH-PAR-006..007, 011, EVH-RWD-014, 016 | 8A |
| EVH-TST-012 | API do jogador: lista, detalhe, progresso, histórico e recibos com paginação, privacidade e `server_time`. | EVH-API-002, EVH-PAR-001..002, 008, EVH-ADM-012 | 8A |
| EVH-TST-013 | Administração: visão geral, calendário, participantes, filtros, pré-visualização sem efeito real, estados de erro e conflito de edição. | EVH-ADM-001..008, 012..016, EVH-API-001 | 8A |
| EVH-TST-014 | RBAC e segregação: negar UI e chamadas diretas sem permissão, testar os quatro papéis, permissões específicas de ações críticas, autenticação reforçada/MFA e revogação imediata definidos em D-20, registrando tentativas negadas. | EVH-SEC-001, EVH-ADM-011, 014, EVH-WLD-007 | 8A |
| EVH-TST-015 | Auditoria: trilha append-only para mutações/ações sensíveis, antes/depois, ator, motivo, correlação, leitura restrita e não exposição de segredos. | EVH-SEC-002, EVH-ADM-010, EVH-API-001 | 8A |
| EVH-TST-016 | Contratos de API: idempotência repetida/divergente, `If-Match`/conflito, validação, erros estáveis, paginação/filtros e rate limit. | EVH-API-001..003, EVH-SYNC-002..003 | 8A |
| EVH-TST-017 | Injeção de falha no núcleo: queda/timeout entre transição, outbox e resposta; reconciliação sem duplicar estado/evento. | EVH-SCH-010..011, 013, EVH-SYNC-001, 003 | 8A |
| EVH-TST-018 | Recompensas de inventário, ouro, gemas e alimentos: configurar, concluir, resgatar e conferir saldo/ledger/recibo. | EVH-RWD-001..004 | 8B |
| EVH-TST-019 | Recompensas de cartas, fragmentos, ovos e dragões: catálogo, quantidade, destino e limites. | EVH-RWD-006..009 | 8B |
| EVH-TST-020 | Recompensas de moeda especial, experiência, itens especiais, construções e recursos de mundo: alvo, tipo, mundo de destino e limites. | EVH-RWD-005, 010..013 | 8B |
| EVH-TST-021 | Idempotência/concorrência de claim: cliques duplos, retries, corrida entre resgates, repetição permitida/proibida, estoque e limites. | EVH-RWD-014, 016, EVH-API-003 | 8B |
| EVH-TST-022 | Falha e compensação: falha transitória/definitiva em adapter, falha parcial multi-reward, rollback/saga, estorno e estado final consistente. | EVH-RWD-015, 017, EVH-SYNC-001 | 8B |
| EVH-TST-023 | Ledger e recibos: estados, tentativas, referência transacional, reconstrução de saldo/projeção e reconciliação com domínio. | EVH-RWD-017, EVH-ADM-009, 014 | 8B |
| EVH-TST-024 | Política de resgate: manual, automático ou ambos; visualização de disponíveis/resgatadas/expiradas; expiração, notificação e pós-término conforme D-18 aprovada. | EVH-RWD-018, EVH-PAR-011 | 8B |
| EVH-TST-025 | Contratos de todas as categorias de recompensa aprovadas em D-17 e seus adapters/mapeamentos: parâmetros válidos, referência inexistente, quantidade inválida, idempotência e efeito no domínio proprietário, incluindo contrato próprio para decorações e conteúdos desbloqueáveis. | EVH-RWD-001..013 | 8B |
| EVH-TST-026 | Outbox: publicação pelo menos uma vez, retry/backoff, consumidor duplicado, backlog e falha permanente visível. | EVH-SYNC-001, EVH-RWD-017 | 8B |
| EVH-TST-027 | Intervenção administrativa em claim: retry/reconciliação/compensação autorizados, negados sem permissão e sempre idempotentes/auditados. | EVH-ADM-009, 014, EVH-RWD-014..017 | 8B |
| EVH-TST-028 | Relatórios/estatísticas/exportação: consistência com ledger, filtros, paginação, permissão, minimização e retenção. | EVH-PAR-009, EVH-ADM-015, EVH-API-001 | 8B |
| EVH-TST-029 | Ponta a ponta: administrador cria biblioteca/versão, publica, agenda; jogador entra, progride, conclui, resgata, consulta histórico; auditoria confirma tudo. | EVH-LIB, EDT, REP, SCH, PAR, RWD, ADM, API, SEC | 8B |
| EVH-TST-030 | Multi-mundo e regressão final: reprises simultâneas, isolamento de progresso/claims/recompensas entre mundos, regressão das suítes existentes, desempenho e revisão de segurança. | EVH-WLD-001..008, EVH-SYNC-003, EVH-SEC-001..003 | 9/10 |

- **Cobertura D-17:** os cenários 018–025/adapters devem cobrir todas as categorias aprovadas em D-17, inclusive `decorações` e `conteúdos desbloqueáveis`, cujo contrato/mapeamento próprio deve ser validado na FASE 8B quando não houver domínio proprietário equivalente. Os 30 cenários e a distribuição por fase permanecem inalterados.
- **Tipos:** testes unitários de regras/validações; integração com SQLite real em banco temporário; concorrência com transações/processos concorrentes; injeção de falha/timeout; contrato de API; E2E do fluxo administrativo e do jogador; regressão das suítes atuais; revisão de acessibilidade e segurança. A distribuição de fases é 17 cenários em 8A (`001..017`), 12 em 8B (`018..029`) e 1 em 9/10 (`030`).

### 19.13 Detalhamento dos riscos EVH (extensão de `R-13` a `R-24`)

`PROPOSTO` — A matriz da seção 15 permanece a visão resumida; abaixo está o tratamento planejado.

| Risco | Descrição/impacto | Mitigação proposta | Decisão relacionada |
|---|---|---|---|
| R-13 | Registro histórico impreciso apresentado como oficial, gerando conteúdo enganoso. | Curadoria com fontes, status de confirmação, revisão antes de publicar e texto que diferencie fato de interpretação. | D-13 |
| R-14 | Alteração de versão publicada muda regras de evento em andamento. | Imutabilidade de `published`, nova versão para correção, snapshot referenciado pela reprise e auditoria com hash. | D-13/D-14 |
| R-15 | Fuso, DST ou pausa mal tratados causam janelas erradas ou progresso inconsistente. | UTC como autoridade, fuso IANA, testes de DST, intervalos de pausa persistidos e semântica de suspensão/retomada conforme D-14 aprovada. | D-14/D-22 |
| R-16 | Queda do servidor perde ativação/encerramento ou duplica transição. | Scheduler durável, idempotência, lock/compare-and-set, reconciliação por tempo real decorrido, bloqueio de recompensas em recuperação e auditoria conforme D-15 aprovada. | D-15 |
| R-17 | Claim duplicado ou entrega parcial de recompensas gera perda/economia inflada. | Unicidade no banco, adapter idempotente, transação única ou saga com compensação, ledger/recibos e testes de concorrência. | D-17/D-18 |
| R-18 | Domínios de jogo ainda não têm contrato de adapter suficiente para vendas/entrega confiáveis. | Implementar EVH após fundações e adapters das FASES 1–7; validar capacidades por domínio; não habilitar recompensa sem adapter testado. | D-17 |
| R-19 | Progresso/recompensa vaza ou se mistura entre Mundo Normal, Mundo Antigo e outros mundos. | `scope_key`/mundo explícitos, constraints, autorização por contexto, testes multi-mundo e destino de recompensa congelado. | D-16 |
| R-20 | Administrador abusa de publicação, transição ou intervenção em claim. | Quatro papéis de D-20, menor privilégio, permissões específicas para ações críticas, autenticação reforçada com possibilidade de MFA, revogação imediata, rate limit, confirmação, motivo e auditoria append-only. | D-20 |
| R-21 | Uso de mídia/texto legado sem direito de licenciamento. | Registro obrigatório de origem/licença, aprovação antes da exibição, trilha de curadoria e remoção/substituição de item não autorizado. | D-13/D-24 |
| R-22 | Alteração futura de catálogo deixa referências históricas órfãs. | Snapshot congelado, IDs/referências estáveis, validação de publicação e política de compatibilidade para itens removidos. | D-24 |
| R-23 | Cliente adultera progresso, conclusão, janela ou recompensa. | Cálculo e entrega exclusivamente no servidor, eventos de domínio comprovados, ledger idempotente, autorização e limites. | D-16/D-17 |
| R-24 | Retenção excessiva de histórico/participações expõe dados pessoais ou dificulta operação. | Conforme D-24 aprovada: armazenar apenas dados necessários, restringir acesso, conservar/excluir conforme finalidade e lei, logs sem dados sensíveis e revisão de privacidade/LGPD; prazos configuráveis. | D-24 |

**Situação das decisões relacionadas:** `D-13` a `D-24` foram aprovadas em 2026-12-23 e as mitigações acima passam a observar essas escolhas; os riscos permanecem em monitoramento e o desenho EVH continua `PROPOSTO`. Parâmetros deixados configuráveis (prazos de retenção, MFA, valores, limites, critérios, fórmulas e políticas de conflito) não foram fixados por esta aprovação.

### 19.14 Decisões EVH aprovadas — detalhamento de `D-13` a `D-24`

`PROPOSTO` — As decisões de produto abaixo foram aprovadas formalmente em 2026-12-23 e estão incorporadas ao desenho. A aprovação formaliza escolhas de produto e não autoriza implementação, não altera a classificação de evidência nem o status `PROPOSTO` do EVH; a FASE 1 permanece condicionada à autorização explícita. Parâmetros que o registro deixou configuráveis (valores, limites, prazos, fórmulas, retenção, MFA, rankings, metas e políticas de conflito) não foram fixados por esta aprovação e não podem ser tratados como constantes oficiais.

| ID | Tema | Decisão aprovada (resumo) | Status |
|---|---|---|---|
| D-13 | Curadoria, fontes e licenciamento | Fontes/evidências registradas, classificação das informações, material protegido só com autorização/licença, cadastro manual com incertezas identificadas e histórico de versões. | APROVADA |
| D-14 | Pausa e retomada | Administrador pausa globalmente ou por jogador; progresso e contagem de tempo suspensos; retomada do ponto; registro de responsável, horários e motivo. | APROVADA |
| D-15 | Recuperação e downtime | Estado persistido, recuperação automática, recálculo por tempo real, sem duplicidade, registro de falhas e bloqueio de recompensas em recuperação até validação. | APROVADA |
| D-16 | Participação | Abertura automática para elegíveis ou inscrição; requisitos configuráveis; progresso individual persistido; entrada tardia se habilitada. | APROVADA |
| D-17 | Recompensas | Categorias aprovadas, entrega validada pelo servidor, histórico/auditoria, idempotência, parâmetros configuráveis, bloqueio de recompensa inválida e reconciliação. | APROVADA |
| D-18 | Política de resgate | Automático ou manual, visualização de estados, identificação por jogador/evento, transação segura, antidup, registro e prazo/regras configuráveis. | APROVADA |
| D-19 | Ranking | Individual, por equipe ou inexistente; pontuação validada; critérios/desempate configuráveis; abrangência global/mundo/grupo; auditoria e histórico. | APROVADA |
| D-20 | Administração e segurança | Quatro papéis, autorização e permissões específicas, auditoria, revogação imediata, autenticação reforçada com possibilidade de MFA e validação no backend. | APROVADA |
| D-21 | Missões e eventos globais | Missões individuais/cooperativas/competitivas, diárias/semanais/específicas, objetivos globais, progresso no servidor, metas configuráveis e antidup. | APROVADA |
| D-22 | Datas, fuso e DST | UTC no servidor, fuso escolhido pelo administrador, visualização no fuso do jogador, tratamento de DST e relógio do servidor nas transições. | APROVADA |
| D-23 | Offline e sincronização | Consulta/cache local de dados sincronizados, ações pendentes até reconexão, servidor autoritativo, sincronização idempotente e confirmação ao jogador. | APROVADA |
| D-24 | Stack, privacidade e retenção | Node.js/Express/SQLite integrados ao Expo/React Native, persistência evolutiva, minimização, acesso restrito, retenção/expurgo conforme finalidade e lei. | APROVADA |

#### D-13 — Curadoria, fontes e licenciamento

**Status:** APROVADA em 2026-12-23.

- Registrar as fontes e evidências utilizadas nos registros históricos.
- Classificar as informações como confirmadas, inferidas, propostas ou desconhecidas.
- Utilizar material protegido somente quando houver autorização ou licença compatível.
- Permitir o cadastro manual de informações cuja documentação completa não esteja disponível, desde que as incertezas sejam identificadas.
- Preservar o histórico de versões dos registros.

#### D-14 — Pausa e retomada

**Status:** APROVADA em 2026-12-23.

- O administrador pode pausar qualquer reprise ativa, globalmente ou apenas para jogadores determinados.
- A pausa suspende o progresso e a contagem de tempo.
- A retomada continua do ponto em que parou.
- O sistema deve registrar responsável, horário, motivo e eventual horário de retomada.

#### D-15 — Recuperação e downtime

**Status:** APROVADA em 2026-12-23.

- Persistir os estados das reprises no banco de dados.
- Recuperar automaticamente o estado após queda ou reinicialização.
- Recalcular horários com base no tempo real decorrido.
- Impedir duplicação de missões, progresso e recompensas.
- Registrar falhas e recuperações.
- Uma inconsistência deve colocar a reprise em estado de recuperação e bloquear recompensas até a validação.

#### D-16 — Participação

**Status:** APROVADA em 2026-12-23.

- O evento pode abrir automaticamente para jogadores elegíveis.
- Os requisitos podem incluir nível, mundo, quantidade de dragões e outras condições configuráveis.
- O progresso é individual e persistido.
- A entrada tardia pode ser permitida quando habilitada.
- A participação pode ser automática ou mediante inscrição.

#### D-17 — Recompensas

**Status:** APROVADA em 2026-12-23.

- As recompensas podem incluir: ouro, comida, gemas, moedas especiais, dragões, ovos, fragmentos, cartas, itens especiais, experiência, recursos específicos de cada mundo, construções, decorações e conteúdos desbloqueáveis.
- A entrega deve ser validada pelo servidor.
- Deve existir histórico de entrega e auditoria.
- O sistema deve impedir duplicidade.
- Quantidade, limite, estoque e requisitos são configuráveis.
- Recompensa inexistente ou incompatível com o mundo do jogador deve ser bloqueada.
- Falhas devem ser reconciliadas sem duplicar prêmios.

#### D-18 — Política de resgate

**Status:** APROVADA em 2026-12-23.

- As recompensas podem ser automáticas ou exigir resgate.
- O jogador deve visualizar recompensas disponíveis, resgatadas e expiradas.
- O resgate deve ser identificado por jogador e evento.
- O resgate deve ocorrer em transação segura no servidor.
- Cliques repetidos, reconexões e tentativas simultâneas não podem duplicar recompensa.
- Registrar data, jogador, evento e resultado.
- O administrador pode configurar prazo e regras para recompensas não resgatadas.

#### D-19 — Ranking e competição

**Status:** APROVADA em 2026-12-23.

- O ranking pode ser individual, por equipe ou inexistente.
- A pontuação deve ser calculada e validada pelo servidor.
- Critérios de pontuação e desempate são configuráveis.
- A abrangência pode ser global, por mundo ou por grupo.
- O jogador deve consultar sua posição e pontuação.
- O sistema deve impedir manipulação e auditar alterações.
- O ranking deve ser encerrado e preservado como histórico ao final da reprise.

#### D-20 — Administração e segurança

**Status:** APROVADA em 2026-12-23.

- Papéis: administrador principal, administrador de eventos, moderador e consulta.
- Apenas usuários autorizados podem criar, editar, publicar, pausar ou encerrar eventos.
- Ações críticas exigem permissões específicas.
- Todas as ações administrativas devem possuir registro de auditoria.
- A revogação de acesso deve ser imediata.
- Deve existir autenticação reforçada, com possibilidade de MFA.
- O backend deve validar todas as permissões.

#### D-21 — Missões e eventos globais

**Status:** APROVADA em 2026-12-23.

- Eventos podem conter missões individuais, cooperativas ou competitivas.
- Missões podem ser diárias, semanais ou específicas.
- Eventos podem possuir objetivos globais compartilhados.
- O progresso deve ser contabilizado pelo servidor.
- Metas coletivas são configuráveis.
- O administrador pode configurar metas, etapas, requisitos e recompensas.
- Impedir contabilização duplicada.

#### D-22 — Datas, fuso e DST

**Status:** APROVADA em 2026-12-23.

- O servidor deve armazenar horários em UTC.
- O administrador escolhe o fuso do evento.
- O jogador visualiza no fuso de sua experiência.
- DST deve ser tratado.
- Agendamentos, pausas, retomadas e encerramentos usam o relógio do servidor.
- Reinício não pode alterar indevidamente os horários.

#### D-23 — Offline e sincronização

**Status:** APROVADA em 2026-12-23.

- O jogador pode consultar informações e progresso já sincronizados.
- O cliente pode armazenar localmente dados de eventos, missões e recompensas.
- Ações dependentes de validação ficam pendentes até a reconexão.
- O servidor é autoridade para pontuação, conclusão, elegibilidade e entrega.
- A sincronização deve ser idempotente.
- O jogador recebe confirmação de sincronização.
- Eventos com prazo seguem o relógio do servidor mesmo offline.

#### D-24 — Stack, privacidade e retenção

**Status:** APROVADA em 2026-12-23.

- Manter Node.js, Express e SQLite integrados ao Expo/React Native.
- Persistência preparada para evolução.
- Armazenar apenas dados necessários.
- Proteger dados e restringir acesso administrativo.
- Conservação/exclusão conforme finalidade e lei.
- Auditoria restrita.
- Permitir expansão/migração sem reconstruir o módulo.

### 19.15 Dependências, ordem de implementação e critérios de aceite

`PROPOSTO` — A ordem preserva o princípio de não construir EVH sobre fundações de economia, mundo e administração ainda ausentes. A seção 17.1 lista as dependências técnicas; a seção 12 contém o roadmap resumido.

| Etapa | Escopo principal | Pré-requisitos | Critério de saída |
|---|---|---|---|
| FASE 0 | Auditoria e documentação, incluindo este complemento EVH. | Nenhum. | Documentos revisados, D-01..D-24 aprovadas em 2026-12-23 registradas, parâmetros não fixados mantidos configuráveis e nenhuma alteração de código. |
| FASE 1 | RBAC, auditoria append-only, validação compartilhada, idempotência, scheduler persistente, migrations e backup/restauração. | Aprovação do plano, decisões aprovadas aplicáveis (D-12, D-23 e D-24 entre elas) e autorização explícita da FASE 1. | Fundação testada e disponível para os módulos seguintes. |
| FASES 2–7 | Domínios de jogo e adapters: mundos/construções, dragões, ovos, economia/inventário/cartas/fragmentos/recursos, social e batalhas, conforme roadmap existente. | FASE 1 e decisões de produto aprovadas de cada domínio (D-01..D-12), com parâmetros configuráveis definidos antes da implementação. | Cada domínio expõe operação transacional/idempotente necessária ao adapter EVH e respeita as regras aprovadas e os parâmetros configurados. |
| FASE 8A — núcleo EVH | Biblioteca, edições/versões imutáveis, agenda/reprises, participação, ledger/projeção, APIs, RBAC/auditoria, painel administrativo essencial e experiência do jogador. | FASE 1; decisões D-13..D-24 aprovadas aplicáveis (fontes, pausa, recuperação, participação, administração e fuso); testes 001–017. | Fluxo sem recompensas reais funciona; scheduler recupera quedas; versões são imutáveis; autoria/estado auditados; claims validados com doubles de teste e sem adapter de produção habilitado. |
| FASE 8B — recompensas e integrações | Adapters/mapeamentos para todas as categorias de recompensa aprovadas em D-17, claims/ledger/recibos, outbox/saga/compensação, retry administrativo, relatórios/exportação e E2E. | FASE 8A; domínios das FASES 2–7 estáveis; D-17/D-18/D-19/D-21 aprovadas e regras de incentivo aplicáveis. | Todas as categorias aprovadas em D-17 entregues via mapeamento/adapters com idempotência, incluindo contrato próprio para decorações e conteúdos desbloqueáveis quando não houver domínio equivalente; falhas sem entrega silenciosa; testes 018–029 aprovados. |
| FASE 9 — multi-mundo | Regras e validação completas para Mundo Normal, Mundo Antigo e outros mundos, reprises simultâneas e isolamento de escopo. | FASE 8B; D-01..D-03 aprovadas (regras gerais; parâmetros configuráveis) e D-16/D-19 aprovadas; domínios de mundo disponíveis. | Progresso, claims e recompensas isolados por mundo; transferências explícitas validadas; cenários multi-mundo aprovados. |
| FASE 10 — endurecimento e liberação | Offline conforme D-23 aprovada, desempenho, segurança, acessibilidade, regressão completa, documentação operacional e ensaio de restauração. | FASES 8A/8B/9; D-24 aprovada. | `EVH-TST-030` aprovado, regressão sem falhas críticas, riscos mitigados e runbook validado. |

**Critérios de aceite globais propostos para EVH:**

- 103 requisitos rastreáveis a testes/evidências aprovados, sem requisito essencial sem verificação; `EVH-TST-001..030` planejados/executados conforme a fase.
- Nenhuma versão publicada editável; nenhuma reprise reabre após estado terminal; nenhuma transição/claim duplicado sob repetição ou concorrência.
- Reinício/downtime recuperam o estado conforme D-15 aprovada, com recálculo pelo tempo real decorrido, trilha de reconciliação, bloqueio de recompensas em recuperação até validação e sem perda/duplicação.
- Todas as categorias de recompensa aprovadas em D-17 entregues pelo domínio proprietário via mapeamento/adapters com idempotência, ledger e recibo, incluindo decorações e conteúdos desbloqueáveis com contrato próprio quando necessário; falhas parciais resultam em estado compensado ou pendência operacional explícita.
- Isolamento entre mundos comprovado; autorização negada no servidor para acessos diretos sem permissão; trilha de auditoria consultável e protegida.
- Suítes existentes preservadas e regressão aprovada; acessibilidade básica e estados de erro/offline revisados; documentação técnica e operacional atualizada.
- Nenhum segredo, dado pessoal excessivo ou mídia sem autorização exposto em API, UI, logs ou exportações.

### 19.16 Resumo quantitativo e situação do complemento EVH

**Requisitos propostos**

| Grupo | Quantidade |
|---|---:|
| `EVH-LIB` — biblioteca histórica | 10 |
| `EVH-EDT` — edição, rascunho e versionamento | 10 |
| `EVH-REP` — reprises e estados | 8 |
| `EVH-SCH` — agenda, tempo e ciclo operacional | 13 |
| `EVH-PAR` — participação e progresso | 11 |
| `EVH-RWD` — recompensas e integrações | 18 |
| `EVH-WLD` — escopo por mundo e multi-mundo | 8 |
| `EVH-ADM` — painel administrativo | 16 |
| `EVH-API` — APIs e contratos | 3 |
| `EVH-SEC` — segurança e auditoria | 3 |
| `EVH-SYNC` — sincronização, offline e recuperação | 3 |
| **Total** | **103** |

**Planejamento de verificação e governança**

| Item | Quantidade/status |
|---|---|
| Testes planejados `EVH-TST-001..030` | 30 (17 em 8A, 12 em 8B, 1 em 9/10); nenhum executado |
| Riscos EVH detalhados | 12 (`R-13` a `R-24`), em monitoramento |
| Decisões EVH aprovadas | 12 (`D-13` a `D-24`), `APROVADAS` em 2026-12-23 |
| Decisões de produto aprovadas | 12 (`D-01` a `D-12`), `APROVADAS` em 2026-12-23; parâmetros não fixados permanecem configuráveis |
| Total de decisões aprovadas | 24 (`D-01` a `D-24`), sem autorização de implementação ou da FASE 1 |
| Adaptadores de recompensa previstos | Mapeamento explícito para todas as categorias de D-17 (13 `reward_type` iniciais + contratos próprios para decorações e conteúdos desbloqueáveis quando necessário) |
| Fases de implementação EVH | 8A, 8B, 9 e 10, após FASES 1–7 |

**Situação documental no fechamento original da FASE 0:** o complemento EVH estava documentado como `PROPOSTO`, sem implementação. O adendo 20 registra a evolução posterior e prevalece para o estado atual de migrations, banco e FASE 1. Nenhum parâmetro configurável foi fixado pelo adendo.

## 20. Adendo — Implementação e validação da FASE 1 (2026-12-24)

**Estado:** implementada e aplicada ao banco de desenvolvimento local; regressão backend e cliente aprovada. Nenhuma decisão D-01 a D-24 foi modificada.

- Migrations versionadas 1–4: baseline, fundações de segurança/idempotência/auditoria/sincronização, guards de integridade e auditoria append-only. Banco existente adotado sem reaplicar baseline; `user_version=4`.
- Backup pré-migration preservado em `backups/dragon-one-phase1-pre-migration-20261224.sqlite`, SHA-256 `489E935DF83EC7CE47396A5CAA8702B49EB4C4850B6F2C982FDDC0670763B7CE`; backup pós-migration v4 em `backups/dragon-one-phase1-post-migration-v4-20261224.sqlite`, SHA-256 `079B810791807F8C1ACADA5141469F5FFF61D5A44BD617053877C02410486C9C`. Ambos passaram `integrity_check` e `foreign_key_check`.
- RBAC inclui quatro papéis de D-20; permissões são verificadas no servidor e consultadas por requisição para revogação imediata. Papel legado `admin` não recebe papel administrativo novo automaticamente; grant/revoke exige operador local e registra auditoria.
- Validação compartilhada de IDs; triggers impedem quantidades negativas, capacidade inválida, progresso negativo, habitat de outro jogador, pais de outro jogador e reprodução ativa duplicada.
- Mutações autenticadas de jogador/reprodução exigem `Idempotency-Key`; respostas e resultados são persistidos. Uma chave repetida retorna a resposta original; mesmo key com request diferente retorna conflito.
- Auditoria estruturada regista mutações de jogador/reprodução, com correlation ID e detalhes minimizados. O cache local de operações usa SecureStore no Android e localStorage na Web; ações de mutação ficam pendentes sem conexão e são enviadas com a mesma chave após uma resposta autenticada bem-sucedida.
- Verificação registrada: 27 testes backend e 48 de cliente aprovados; `tsc --noEmit` e `expo lint` sem erros; exportações Web e bundle Android aprovados. Não houve APK/instalação nem ensaio em dispositivo; armazenamento Android offline ainda precisa de validação em build instalado.
- Dependências não foram instaladas. `expo-sqlite` foi tentado pelo comando de instalação compatível do SDK, mas a rede do ambiente estava desabilitada; o pacote foi removido do manifesto para não deixar dependência incompleta. O armazenamento Android atual usa SecureStore e deve ser substituído/expandido caso o volume da outbox ultrapasse os limites práticos do armazenamento seguro.
- Retenção/expurgo de idempotência, auditoria e outbox permanece pendente de política operacional alinhada a D-24. A FASE 2 pode iniciar após fechar esse limite do armazenamento local e o teste do build/dispositivo Android.


## 21. Addendum - FASE 2 started (2026-12-24)

**Status:** in progress. FASE 2 is not complete; decisions D-01 through D-24 are unchanged.

- Migration 5 (`worlds-islands-buildings-foundation`) adds `worlds`, `player_world_progress`, `world_islands`, `world_building_catalog` and `player_buildings` without deleting or rebuilding legacy tables.
- Mundo Normal is the primary active world. Existing accounts and islands were mapped; new registration creates progress and maps its primary island in the same transaction.
- Authenticated read APIs: `GET /api/worlds` and `GET /api/worlds/:worldKey`, scoped to the authenticated player.
- Initial catalog management APIs: `GET /api/admin/worlds/:worldKey/buildings` and `PUT /api/admin/worlds/:worldKey/buildings/:buildingKey`, restricted to `worlds.manage` (`principal_admin`); changes require `Idempotency-Key` and are audited, including denials.
- Catalog configuration uses JSON and does not invent prices, times, limits or requirements; no new building is enabled by seed.
- Reference v4 backup: `backups/dragon-one-pre-phase2-v4-20261224.sqlite`, SHA-256 `079B810791807F8C1ACADA5141469F5FFF61D5A44BD617053877C02410486C9C`, `integrity_check=ok`, no FK violations.
- After migration: real database v5, 2 players, 2 world progress records, 2 mapped islands, `integrity_check=ok`, no FK violations. Backend suite passed 31/31.
- Remaining work: transactional build and upgrade operations using configured parameters; layout/placement, limits and compatibility; client UI; integration of legacy habitats; domain events; further authorization and concurrency tests; operations documentation.
- Android and retention tasks from FASE 1 remain open but do not block this structural work. See the Execution Diary for the current checkpoint.


## 22. Addendum - World buildings and habitats (2026-12-24)

**Status:** FASE 2 remains in progress.

- Migration 6 adds world-scoped habitats, backfills legacy habitat links, scopes owned dragons to a world, and adds SQLite guards for player/world ownership and capacity.
- A configured building in category `habitat` creates its world habitat on completion. Its element and capacity come from the administrator configuration; capacity upgrades are applied after the configured timer and cannot reduce capacity.
- Authenticated endpoints support build, upgrade, world-habitat assignment, and world view. Resource debits and building rows are committed in a SQLite transaction; writes are idempotent and audited.
- The island screen now displays configured buildings and world habitats, supports construction, upgrades, and dragon assignment, and uses the existing offline operation queue for mutations.
- Backup before migration 6: `backups/dragon-one-pre-world-habitats-v5-20261224.sqlite`, SHA-256 `88C944C168BB0EAD395370389A37A039A83BFB76B45193B62F93AB895837CFBA`, version 5, integrity OK, no FK violations.
- Database after migration: version 6, 4 world habitats (including mapped legacy habitats), 2 owned dragons, 1 legacy assignment mapped; integrity OK and no FK violations.
- Validation: backend 34/34; client 50/50; TypeScript and lint passed; Expo Web and Android exports succeeded. Exports are bundles, not installed builds.
- Remaining FASE 2 work: editable placement/layout with configured boundaries and collision rules; complete building/habitat administration UI and world unlock/progress flows; broader concurrency/security and integration tests; physical Android and offline verification. No gameplay values were added as defaults.


## 23. Addendum - Layout configuravel e tela da ilha (2026-12-24)

- Administradores podem gravar configuracao JSON de mundo por `PUT /api/admin/worlds/:worldKey/settings`, com RBAC, idempotencia e auditoria.
- Quando `config.layout` existe, o servidor exige coordenadas inteiras e footprint configurado, valida limites e evita colisao. Mudancas de dimensoes nao podem expulsar construcoes ja posicionadas. Sem layout configurado, nenhum tamanho ou posicao de produto e presumido.
- A tela da ilha solicita coordenadas apenas para mundos com layout configurado e mostra custos/tempos presentes no catalogo.
- Revalidacao: backend 34/34, cliente 50/50, TypeScript/lint aprovados e exportacoes Web/Android aprovadas.
- FASE 2 continua aberta para UI administrativa, progresso/desbloqueio, testes de concorrencia e completude de sistemas de construcao. ADB nao conectou ao daemon local; validacao Android instalada/offline segue pendente.


## 24. Addendum - Admin catalog UI (2026-12-24)

- Added an admin tab that appears only after `GET /api/admin/permissions` confirms `principal_admin`. The server remains the authority for all settings mutations; no account received a role automatically.
- The screen loads and edits world JSON, lists building catalog entries, and creates or updates category/config/enabled fields with idempotent PUT requests. JSON is checked client side and fully validated server side.
- The UI has no hard-coded cost, duration, layout, capacity, element, unlock, or requirement values.
- Client validation after this UI: 51/51 tests, TypeScript and lint passed; Web and Android Expo exports succeeded. These remain bundle checks, not device tests.
- FASE 2 remains in progress. Unlock/progress management, world catalog validation tooling, more integrated UI testing and physical Android/offline evidence remain open.


## 25. Addendum - World availability and player switching (2026-12-24)

- The admin API/screen can register a world with an approved D-02 availability state, open it globally, and update one player's progress independently. New player records remain locked in an active non-Normal world until individually unlocked.
- Unlock creates a separate world island only after an explicit/configured island name. No resource or dragon transfer is performed.
- Player world list and dragon collection are filtered by the active world key. The island screen can switch only to worlds whose player progress is active.
- Backend suite: 35/35; client suite: 51/51; TypeScript and lint passed; Web and Android Expo exports passed.
- The game remains incomplete. Breeding, economy and other domains are not yet world-scoped, the new world does not grant a dragon, and Android device/offline validation is still unavailable. These follow-up items remain for later phases and must not be inferred as done.

## 26. Addendum - Catalogo de dragoes e reproducao por mundo (2026-12-24)

- SQLite v7 adiciona `world_dragon_catalog` por mundo e vincula posses a sua entrada. O backfill colocou as especies base existentes no Mundo Normal; novas especies exigem metadados explicitamente configurados. Nenhuma classe, aparencia ou estatistica ausente foi inferida.
- A enciclopedia do mundo expoe descoberta derivada de posse e respeita disponibilidade. Criar especie nao cria receita automaticamente.
- SQLite v8 vincula sessoes de reproducao e ovos ao mundo. Pais devem pertencer ao mesmo mundo e catalogo; resultados e chocagem ficam no mesmo mundo. As telas permitem alternar entre mundos ativos/desbloqueados.
- SQLite v9 cria `world_inventory` e `world_inventory_ledger`. Saldos antigos foram mapeados ao Mundo Normal sem inventar movimentos historicos; mundos novos nao recebem saldo por transferencia. Debitos de construcao, melhoria e alimentacao consultam o mundo e geram ledger append-only. A tabela `inventory` legada espelha somente o Mundo Normal.
- Backend 39/39, cliente 51/51, TypeScript/lint aprovados e exports Expo Web/Android concluídos após v9. Banco de desenvolvimento v9, integrity OK e sem violacoes FK.
- Estas adendas registram implementacao incremental, nao conclusao das FASES 2-10. Permanecem pendentes producao/loja/recompensas completas e saldo especial, receitas e tempos configuraveis por mundo, outros sistemas das FASES 4-10, runtime real, dispositivo Android e offline instalado.

## 27. Addendum - Receitas de reproducao configuraveis por mundo (2026-12-24)

- SQLite v10 adiciona receitas/resultados separados por mundo e associa sessoes a receita e snapshot JSON. O backfill preserva tempos, pesos e resultados legados no Mundo Normal; mundos novos nao recebem receitas implicitamente. Sessoes em andamento usam os valores congelados mesmo apos edicao administrativa.
- As rotas de consulta/inicio/conclusao usam as receitas e catalogos do mundo ativo. O admin protegido por `worlds.manage` permite listar e atualizar chave, pais, tempos, estado e resultados; valida referencias no catalogo, exige idempotency key e registra auditoria. A tela admin Expo permite editar receitas com JSON explicito.
- Backup pre-migration: `backups/dragon-one-pre-world-recipes-v9-20261224.sqlite`, SHA-256 `5E52DD84357B12E4763F0827136A81041550ECAA2F5AE410CE0E2E07184D54F8`, v9, `integrity_check=ok`, zero FKs.
- Banco apos migration v10: 6 receitas e 13 resultados no Normal; 0 sessoes pre-existentes; `integrity_check=ok`, zero violacoes FK.
- Backend 40/40 e cliente 51/51; TypeScript, lint, export Expo Web e export Expo Android passaram. Exports comprovam bundle/compilacao, nao instalacao nem execucao em Android fisico ou offline.
- FASES 2-10 continuam abertas. Proxima tarefa independente: producao configuravel de recursos por construcoes/fazendas, sem criar valores ausentes. Persistem validacao runtime/dispositivo, recursos/sistemas pendentes e conclusao de integracao.

## 28. Addendum - Coleta de producao configurada (2026-12-24)

- SQLite v11 registra marco de producao por construcao. Uma construcao concluida pode produzir apenas quando seu catalogo explicita `itemName`, `amountPerCycle`, `cycleSeconds` e `storageCap`; configuracoes ausentes/inconsistentes nao concedem recursos.
- `POST /api/worlds/:worldKey/islands/:islandId/buildings/:buildingId/collect` calcula ciclos com tempo UTC, aplica limite configurado, atualiza `world_inventory` e grava credito append-only no ledger em transacao. A rota exige autenticacao e chave idempotente; a tela Ilha mostra coleta apenas em construcao que declare producao.
- Backup pre-migration: `backups/dragon-one-pre-building-production-v10-20261224.sqlite`, SHA-256 `7F8CFB57FE7C48EAE3A28BCB6F786D3CDCF198717F1D3CAAA3531923FB862A10`, v10, integridade OK, zero FKs. Banco real migrado a v11 com integridade OK, zero FKs e nenhuma construcao alterada.
- Backend 41/41 e cliente 53/53; TypeScript/lint e Expo Web/Android exports aprovados. Continua pendente runtime em navegador, Android instalado/fisico e offline real.
- FASE 5 permanece incompleta: producao foi fundada por configuracao, mas nao inclui armazenamento acumulado persistido independente, loja, recompensas gerais, cartas/fragmentos ou saldo especial. Fases 2-10 e integracao continuam abertas.

## 29. Addendum - Evolucao configuravel de dragoes (2026-12-24)

- SQLite v12 cria regras de evolucao por mundo e historico imutavel. Cada regra explicita especies de entrada/saida, nivel e experiencia minimos, nivel/experiencia resultantes, custo e requisitos de construcoes. Nenhuma regra foi semeada nem aplicada ao catalogo real.
- Administradores com `worlds.manage` podem listar e configurar regras por mundo. Jogadores consultam elegibilidade e executam evolucao na propria posse; o servidor valida mundo, custos e requisitos, registra debit no ledger, atualiza especie/catalogo e grava snapshot no historico em uma unica transacao idempotente.
- A UI admin edita regras e a colecao exibe evolucoes configuradas e pendencias. Migration 13 adiciona guardas para historico/posse, impede evoluir dragao em reproducao ativa e protege compatibilidade com habitat.
- Backup antes da migration 12: `backups/dragon-one-pre-evolution-v11-20261224.sqlite`, SHA-256 `5AA0314145DE8046EB084E39F65539F52005F37B19C3209974D694092C866DF2`, v11, integrity OK, zero FKs. Backup antes da migration 13: `backups/dragon-one-pre-evolution-guards-v12-20261224.sqlite`, SHA-256 `9EE2DD86B77827BB7BF64889D7FA0DA5BE23C80395BFD34EDF829572B36EBC92`, v12, integrity OK, zero FKs.
- Banco real apos migration 13: v13; sem regras/historico injetados; `integrity_check=ok` e zero violacoes FK.
- Backend 42/42, cliente 54/54, TypeScript/lint e Expo Web/Android exports aprovados. Validacao instalada em Android fisico e offline real continua pendente.
- FASE 4 evolucao configuravel implementada, mas FASES 2-10 continuam abertas; progressao completa, economia, social, batalha, eventos, expansoes e estabilizacao seguem em trabalho.
