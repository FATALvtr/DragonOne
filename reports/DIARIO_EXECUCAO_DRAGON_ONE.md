# Diário de execução — Dragon One

## 2026-12-24 — Retomada autônoma e início da FASE 2

### Estado inicial conferido

- Branch: `update/dragon-city-26-17-1`.
- A FASE 1 estava aplicada em SQLite v4, com RBAC, migrations 1–4 e backups previamente verificados.
- As 24 decisões D-01 a D-24 seguem aprovadas e inalteradas. Para a FASE 2, D-01/D-02/D-10 mantêm configuráveis os estados e requisitos de mundo, desbloqueios, custos, tempos, limites e disponibilidade.
- O esquema legado tinha uma ilha por jogador e habitats legados associados aos dragões por `habitat_id`; não havia entidades de mundo/progresso.
- Android instalado/dispositivo, política operacional de retenção e reconexão offline continuam pendentes da FASE 1; não bloqueiam o modelo inicial da FASE 2.

### Trabalho realizado

- Criada migration versionada 5, aditiva, com catálogo de mundos, progresso por jogador/mundo, ilhas no escopo do mundo, catálogo parametrizável de edifícios e instâncias de construção.
- O Mundo Normal foi cadastrado como mundo principal ativo. Dados de contas existentes foram mapeados para ele sem substituir IDs nem remover registros legados.
- Cadastro novo cria progresso ativo e mapeia a ilha principal no Mundo Normal dentro da transação do cadastro.
- Criadas consultas autenticadas `GET /api/worlds` e `GET /api/worlds/:worldKey`, com escopo de jogador, ilhas e construções.
- Testes cobrem migration, FKs, mapeamento legado, cadastro novo, autenticação e escopo por jogador.
- Atualizados testes de FASE 1 para esperar schema v5.

### Backup e validação

- Backup antes da migration: `backups/dragon-one-pre-phase2-v4-20261224.sqlite`.
- SHA-256: `079B810791807F8C1ACADA5141469F5FFF61D5A44BD617053877C02410486C9C`.
- Backup: SQLite v4, `integrity_check=ok`, sem violações FK.
- Banco de desenvolvimento depois da migration: SQLite v5; 2 jogadores, 2 ilhas legadas, 2 progressos de mundo e 2 mapeamentos para Mundo Normal; `integrity_check=ok`, `foreign_key_check` vazio.
- Backend: `node --test` — 30 testes aprovados, 0 falhas.

### Limites e próxima tarefa

A FASE 2 está **em andamento**, não concluída. Ainda faltam gerenciamento administrativo de parâmetros/catálogos, construção e melhoria com custo/tempo configurados, posicionamento/layout, limites e compatibilidade por mundo, experiência de interface, integração completa de habitats legados ao escopo de mundo, eventos de domínio/adapter EVH, testes de concorrência/autorizações e documentação operacional. Nenhum custo, tempo, limite ou regra de desbloqueio foi inventado. Próxima tarefa: especificar e implementar a API administrativa RBAC para catálogo parametrizado, validar seus esquemas sem fixar valores de produto e cobrir autorização/idempotência/auditoria.


## Atualizacao do ciclo - 2026-12-24

- Implementada API administrativa do catalogo em `GET /api/admin/worlds/:worldKey/buildings` e `PUT /api/admin/worlds/:worldKey/buildings/:buildingKey`, autorizada por `worlds.manage` (somente `principal_admin`).
- Alteracoes exigem `Idempotency-Key`; a auditoria registra sucesso e negacao. O teste confirmou replay sem duplicar registro nem auditoria de sucesso.
- Configuracoes sao JSON com tamanho limitado, sem valores de produto predefinidos; catalogo inicial permanece vazio.
- Validacao final backend: `node --test` ? 31 aprovados, 0 falhas. Banco real v5 continua integro e com foreign key check vazio. `git diff --check` passou; apenas avisos normais de conversao LF/CRLF do Git.
- Proxima tarefa: implementar operacoes transacionais para construir e melhorar edificios a partir do catalogo configurado, incluindo requisitos, custo, tempo, escopo por mundo/ilha, idempotencia, auditoria e testes; em seguida conectar a interface.


## Ciclo seguinte - edificios e habitats por mundo - 2026-12-24

### Implementado

- Construir e melhorar edificios com plano configurado (custos, duracao, requisitos de nivel de ilha, limite por ilha e dependencias de edificios concluidos). Debitos e insercoes usam transacao SQLite. Temporizadores sao conciliados no servidor.
- Construcoes da categoria `habitat` criam habitat por jogador/mundo/ilha ao concluir. Capacidade e elemento sao configurados; melhorias de capacidade nao podem reduzir a capacidade nem ficar abaixo da ocupacao.
- Atribuicao de dragoes a habitats de mundo valida propriedade, mundo, elemento e capacidade no backend e no SQLite. Os habitats legados foram mapeados e a rota legada atualiza o novo vinculo.
- Tela Ilha ligada ao mundo, catalogo, construcao, melhoria e atribuicao. Mutacoes usam as chaves existentes e a fila offline.
- Migration 6 aplicada apos backup v5 verificado: `backups/dragon-one-pre-world-habitats-v5-20261224.sqlite`; SHA-256 `88C944C168BB0EAD395370389A37A039A83BFB76B45193B62F93AB895837CFBA`. Banco atual em v6; 4 world habitats, 2 dragoes de jogadores, 1 atribuicao herdada mapeada; integridade OK e FK check vazio.

### Evidencias

- Backend: 34/34 testes. Cobertura inclui catalogo/admin, idempotencia, custo uma vez, insuficiencia, dependencia, timer, melhoria de capacidade, isolamento por jogador/ilha e assignment de habitat.
- Cliente: 50/50 testes. TypeScript sem erros; lint sem erros; export Expo Web e Android concluidos. Nao houve APK/instalacao nem ensaio offline em dispositivo.
- `git diff --check` passou; avisos restantes sao conversao de fim de linha do Git. Nenhum commit criado.

### Pendencias da FASE 2 e proximo trabalho

A fase continua aberta: falta editor de layout/posicionamento e verificacao de colisao/limites configurados; a administracao ainda depende da API e nao de uma tela; faltam fluxos de progresso/desbloqueio de mundo, testes mais amplos de concorrencia e validacao em aparelho Android. Proximo trabalho: tornar o layout configuravel e validado no backend, depois implementar administracao de mundo/catalogo e exercitar o fluxo end-to-end.


## Ciclo de layout configuravel - 2026-12-24

- Endpoint RBAC/idempotente/auditado permite configurar dimensoes do mundo. O servidor valida coordenadas, footprint configurado, bounds e colisao; recusa redimensionamento que torne construcao existente invalida.
- A tela Ilha mostra campos de coordenada somente quando o layout esta configurado. Custos, tempos, footprint, elementos e capacidades sao lidos da configuracao.
- Validacao apos as alteracoes: backend 34/34; cliente 50/50; tsc, lint e diff check sem erros; export Expo Web e Android aprovados.
- FASE 2 ainda nao esta completa. Proximo: UI administrativa para mundos/catalogo, fluxos de progresso e desbloqueio, mais testes de concorrencia/seguranca e validacao instalada/offline. Depois seguir ao dominio de dragoes da FASE 3.


### Fechamento desta rodada de layout

- Repetidos apos a ultima alteracao: backend 34/34; cliente 50/50; TypeScript, lint e git diff check passaram. Exportacoes Web e Android tambem passaram.
- ADB existe em `C:\Windows\adb.exe`, mas falhou ao iniciar o daemon local na porta 5037 (nao conectou ao ADB Server). Nenhum dispositivo/emulador foi validado; build instalado e offline Android continuam pendentes por limitacao do ambiente.
- Backup anterior a migration 6 segue verificado em v5. Banco local permanece v6, integridade OK, FK check vazio. Nenhum commit.


## Interface administrativa de mundo - 2026-12-24

- Criada aba condicional para administradores principais. A UI consulta as permissoes do servidor e nao concede papel por conta propria.
- A tela carrega e edita JSON do Mundo Normal, lista o catalogo de edificios e salva/atualiza chave, categoria, configuracao e disponibilidade usando PUT idempotente.
- API cliente tem testes de permissao, caminho, metodo e chave; todos passaram.
- Evidencias deste ciclo: backend 34/34; cliente 51/51; TypeScript e lint sem erros; Expo Web e Android exportados com a rota admin. Sao bundles; nenhum APK instalado. ADB continua sem conectar ao daemon, sem teste em aparelho.
- Nao foi atribuido papel principal_admin a usuario real. Um operador deve provisionar a conta escolhida com a ferramenta local auditada quando houver identificador confirmado. Nenhum segredo foi adicionado.
- Proximo: modelar/provar progresso e desbloqueios configuraveis de mundo e testar a tela/admin no runtime web. FASE 2 segue aberta; depois avancar catalogo/colecao de dragoes (FASE 3).


## Ciclo de disponibilidade e alternancia de mundos - 2026-12-24

- Administracao permite cadastrar mundo com estado D-02, ativar disponibilidade global e atualizar progresso de um jogador. Ao abrir globalmente, progresso de cada jogador continua bloqueado; desbloqueio individual cria ilha isolada com nome informado/configurado. Nenhum recurso ou dragao e transferido.
- A tela Ilha mostra mundos acessiveis e permite alternar entre os ativos do jogador. A consulta da colecao exige escopo de mundo e filtra por `player_dragons.world_id`. Teste confirmou isolamento entre colecoes Normal/Antigo.
- Validacao: backend 35/35, cliente 51/51, TypeScript/lint passaram, exportacoes Web/Android passaram.
- Limitacoes: reproducoes, economia e outros dominios ainda nao filtram por mundo; desbloquear um novo mundo nao entrega automaticamente dragoes; sem teste Android instalado/offline devido ADB daemon indisponivel. Nao marcar FASE 2 concluida.
- Nenhuma migration ou alteracao no banco real neste ciclo. Nenhum commit. Proximo: tornar as operacoes do catalogo e do mundo visiveis/testaveis em runtime Web e ampliar testes integrados; em paralelo iniciar o catalogo/colecao da FASE 3 sem inventar estatisticas de produto.

## Catálogo de dragões por mundo — 2026-12-24

- Adicionada migration 7 `world-dragon-catalog`: catálogo de espécies associado ao mundo, com chave/nome, elementos múltiplos, raridade, classe, descrição, aparência, stats configuráveis e disponibilidade. Catálogo Normal foi preenchido com os quatro registros-base existentes; classe e aparência permanecem nulas quando não havia dado anterior.
- `player_dragons.world_catalog_id` foi adicionado e preenchido para as duas posses existentes. Triggers mantêm o vínculo por mundo/espécie e recusam combinação inconsistente. A consulta de coleção passa a expor metadados do catálogo, mantendo campos legados por fallback.
- Endpoints admin RBAC para consultar/atualizar metadados por espécie base e mundo; atualização valida basePower explicitamente, exige idempotência e registra auditoria. A UI admin recebeu editor JSON do catálogo Normal.
- Backup antes da migration: `backups/dragon-one-pre-phase3-catalog-v6-20261224.sqlite`, SHA-256 `0EB487283E68D6A7E97E1E3CFC9FCB25FEEA3F2FB15E0BE0B0B06A356CFBDE2C`; backup v6 com integrity ok e zero FKs.
- Banco de desenvolvimento após migration: v7; 4 entradas de catálogo Normal; 2 dragões de jogador mapeados; `integrity_check=ok`; `foreign_key_check` vazio.
- Backend 36/36, cliente 51/51, TypeScript sem erros, lint sem erros, export Expo Web e Android concluídos. CUA falhou ao iniciar o runtime de controle do navegador (erro de caminho de kernel); teste visual Web não realizado. Bundle Android exportado, mas sem APK/instalação/dispositivo.
- Limite ainda aberto: o editor administra espécies-base que já existem; criação de espécie inédita e enciclopédia de descobertos/não descobertos ainda não foram implementadas. O catálogo de mundos novos não recebe automaticamente espécies do Normal, preservando isolamento e evitando cópia implícita de conteúdo.
- FASE 2 permanece aberta, incluindo validação runtime, layout operacional mais completo e Android físico. Próximo: ampliar catálogo/coleção com criação versionável de espécies e enciclopédia sem inventar stats; em paralelo, aprofundar escopo por mundo em reprodução/economia.

### Continuação da FASE 3 — criação e enciclopédia — 2026-12-24

- Administradores com `worlds.manage` agora podem criar espécies inéditas no catálogo de um mundo, informando todos os metadados D-05 e `stats.basePower`; a rota cria o registro-base de compatibilidade e os elementos em uma transação, audita sucesso e protege replay com idempotência. A UI diferencia criação (ID base vazio) de edição.
- Adicionado `GET /api/worlds/:worldKey/dragon-catalog`, autenticado e limitado a mundos ativos/desbloqueados. Entrega a enciclopédia do catálogo do mundo com indicador de descoberta derivado das posses. Espécies indisponíveis continuam visíveis para quem já as possui.
- Testes cobrem criação/replay, RBAC, metadados, elementos, auditoria e contagem/estado de descoberta. Backend 37/37, cliente 51/51, TypeScript e lint sem erros; exports Expo Web e Android concluídos após as alterações da Dragopédia.
- A criação de espécie não define receita de reprodução: essa associação continua no domínio separado de reprodução. O modelo de posse ainda permite compatibilidade legada em mundos sem catálogo configurado. Nenhum dado do catálogo real foi criado ou alterado neste ciclo além da migration/backfill v7 já descritos acima.
- Próxima tarefa: decidir tecnicamente e implementar escopo de mundo em reprodução/ovos, impedindo cruzamento de posse e catálogo entre mundos; depois integrar evolução/economia com configurações explícitas e adicionar reprodução/catálogo world-aware na UI.

## Escopo de reprodução e ovos por mundo — 2026-12-24

- Migration 8 adicionou `world_id` a sessões e ovos, backfill via posse dos pais, índices e guardas SQLite. Sessões rejeitam pais de mundos diferentes/espécies sem entrada no catálogo; ovos precisam referenciar resultado presente no catálogo do mundo; mudança de mundo de pai com histórico de reprodução é bloqueada.
- Rotas de reprodução passaram a aceitar `worldKey` nas consultas e no início, filtrando sessões, ovos, receitas, pais e resultados pelo catálogo disponível no mundo. O hatch cria a posse no mesmo mundo do ovo.
- Telas Reprodução e Ovos agora listam os mundos ativos/desbloqueados e carregam operações no mundo selecionado. A operação ainda preserva normal como padrão de compatibilidade.
- Backup pré-migration: `backups/dragon-one-pre-world-breeding-v7-20261224.sqlite`; SHA-256 `17FC772BB6251A2F63B101DC8A60C1233C52D78115A3E10331FFB7FA4CA757C7`, v7, `integrity_check=ok`, zero FKs.
- Banco real após migration: v8, zero sessões/ovos existentes sem mundo, `integrity_check=ok`, zero violações FK. Checksum da migration aplicado e confirmado pelo bootstrap.
- Backend 38/38; cliente 51/51; TypeScript e lint sem erros; exports Web e Android concluídos. Testes cobrem criação, conclusão e hatch mantendo Mundo Normal, rejeição de tentativa de cruzamento entre mundos, e isolamento de consultas de sessão/ovo.
- Próxima tarefa: aplicar o mesmo escopo aos recursos/economia e construir reprodução configurável por mundo (receitas/tempos/resultados), além de validação runtime Web e Android físico/offline.

## Inventário e ledger por mundo — 2026-12-24

- Migration 9 criou `world_inventory` com unicidade por jogador/mundo/item e saldo não negativo, e `world_inventory_ledger` append-only para movimentações econômicas. O backfill mapeou o saldo histórico existente ao Mundo Normal sem sintetizar transações passadas.
- A tabela `inventory` antiga permanece como espelho do Mundo Normal por compatibilidade. Cadastro cria os mesmos saldos iniciais já usados no sistema somente no Normal; mundos recém-desbloqueados não recebem cópia nem transferência de saldo.
- Consulta de recursos e tela inicial passaram a respeitar o mundo selecionado. Construções/melhorias debitam `world_inventory` do mundo da ilha; alimentação debita o mundo do dragão. Débitos são transacionais e registram delta, saldo resultante, origem e referência.
- Backup pré-migration: `backups/dragon-one-pre-world-inventory-v8-20261224.sqlite`; SHA-256 `8165649B4AE8481C29AB0F54E2C7EBD170129E067DF1ED0F8FC9CB2F269352FD`, v8, integridade OK, zero FKs.
- Banco real após migration: v9; seis itens legados mapeados (três por jogador); ledger sem eventos sintéticos; `integrity_check=ok`; `foreign_key_check` vazio.
- Backend 39/39; cliente 51/51; TypeScript/lint sem erros; exports Expo Web e Android concluídos.
- FASE 5 continua incompleta: fontes de produção, loja, recompensas, cartas/fragmentos, moedas especiais e configuração administrativa ampla seguem pendentes. O saldo inicial Normal segue os valores já existentes; nenhum saldo inicial foi atribuído a mundos novos.
- Próxima tarefa: configurar receitas, durações e resultados de reprodução por mundo, depois integrar produção de recursos em edifícios/fazendas usando parâmetros configuráveis.

## Receitas e resultados de reproducao por mundo - 2026-12-24

- Implementei migration 10 com tabelas `world_breeding_recipes` e `world_breeding_recipe_results`, unicidade de chave por mundo e guardas de catalogo/escopo. Sessoes recebem `world_breeding_recipe_id` e `recipe_snapshot_json`; a conclusao consulta pesos e incubacao congelados no inicio.
- Backfill do Mundo Normal preservou receitas/resultados legados. Novos mundos comecam sem receitas. Seed de banco novo espelha as receitas base no Normal depois do seed legado.
- Admin com `worlds.manage` lista e atualiza receitas com campos explicitos, validacao de pais/resultados do catalogo, idempotencia e auditoria. A UI admin permite inspecionar/editar JSON por chave de mundo.
- Backup pre-migration criado e validado: `backups/dragon-one-pre-world-recipes-v9-20261224.sqlite`, SHA-256 `5E52DD84357B12E4763F0827136A81041550ECAA2F5AE410CE0E2E07184D54F8`, v9, integrity OK, zero FKs. Banco real migrado a v10: 6 receitas, 13 resultados, 0 sessoes pre-existentes, integrity OK, zero FKs.
- Validacao: backend 40/40; cliente 51/51; `tsc --noEmit`, lint e Expo Web/Android exports passaram. Bundle Android nao equivale a instalacao/validacao offline em dispositivo; evidencias fisicas continuam pendentes.
- Nenhum commit. Fases 2-10 permanecem abertas. Proximo: desenhar producao de recursos a partir de configuracao explicita de construcoes/fazendas e validar comportamento em mundo, sem presumir parametros de produto.

## Producao configurada em construcoes - 2026-12-24

- Migration 11 adiciona `last_production_at` a cada construcao de jogador. A coleta valida `itemName`, `amountPerCycle`, `cycleSeconds` e `storageCap` sem defaults de produto, calcula tempo UTC, limita o credito e atualiza inventario/ledger numa transacao.
- A rota de coleta e autenticada, escopada por jogador/mundo/ilha/construcao e idempotente. A tela Ilha oferece coleta em construcoes com bloco `production`; a API cliente envia mundo/ilha/construcao e chave estavel para retry.
- Backup verificado antes da migration: `backups/dragon-one-pre-building-production-v10-20261224.sqlite`, SHA-256 `7F8CFB57FE7C48EAE3A28BCB6F786D3CDCF198717F1D3CAAA3531923FB862A10`, v10, integrity OK, zero FKs. Banco migrado a v11 com integrity OK, zero FKs, zero construcoes existentes.
- Backend 41/41; cliente 53/53; TypeScript e lint aprovados; exports Web e Android aprovados.
- Ainda nao validado em navegador real ou Android fisico; coleta offline foi validada pela rota idempotente/fila cliente apenas em testes unitarios, sem dispositivo. FASE 5 incompleta (loja, recompensas, cartas/fragmentos, recursos especiais e ferramentas economicas), demais fases abertas. Proximo: implementar inventario de itens/cartas/recompensas de forma configuravel, mantendo parametros em branco ate configuracao administrativa explicita.

## Evolucao configuravel e historico - 2026-12-24

- Migration 12 criou `world_evolution_rules` e `dragon_evolution_history`. Sem regras padrao: administrador informa especies, criterios (nivel/XP), resultado, custo e buildingKeys requeridos. Migration 13 adicionou guardas SQL de escopo e integridade, bloqueio de evolucao durante reproducao e compatibilidade com habitat.
- Admin pode listar/atualizar regras por mundo com RBAC, validacao, idempotencia e auditoria. Jogador consulta regras/pendencias e evolui propria posse; uma transacao debita inventario por mundo, grava ledger e historico append-only e atualiza especie/catalogo/XP. Replays nao duplicam custo nem historico.
- UI admin edita regras via JSON explicito; tela de colecao oferece apenas evolucoes elegiveis e mostra pendencias. Teste de integracao cobre RBAC, configuracao, elegibilidade, cobranca, replay e historico imutavel.
- Backup pre-v12: `backups/dragon-one-pre-evolution-v11-20261224.sqlite`, SHA-256 `5AA0314145DE8046EB084E39F65539F52005F37B19C3209974D694092C866DF2`, v11; pre-v13: `backups/dragon-one-pre-evolution-guards-v12-20261224.sqlite`, SHA-256 `9EE2DD86B77827BB7BF64889D7FA0DA5BE23C80395BFD34EDF829572B36EBC92`, v12. Ambos integrity OK e zero FKs.
- Banco real v13, sem regras ou evolucoes de jogadores; integrity OK e zero FKs. Backend 42/42, cliente 54/54, TypeScript/lint e exports Web/Android aprovados.
- Fases 2-10 continuam abertas. Ainda faltam runtime Web, Android fisico/offline, FASE 5 economica, FASE 6 social, FASE 7 batalha, FASE 8 eventos/missoes, FASE 9 expansoes e FASE 10 de integracao/estabilizacao.
