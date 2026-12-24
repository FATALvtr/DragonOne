# Dragon One — Relatório de implementação da FASE 1

**Data:** 2026-12-24  
**Branch:** `update/dragon-city-26-17-1`  
**Decisões de produto:** `D-01` a `D-24` preservadas sem alteração.  
**Estado:** fundações implementadas e migrations aplicadas; exportações Web e Android aprovadas. Instalação e teste em dispositivo Android ainda precisam de verificação antes de considerar a FASE 1 operacionalmente fechada.

## Resumo

Foi implementado o runner de migrations SQLite, adoção segura do schema existente, scripts de backup/restauração em destino novo, RBAC com revogação imediata, validação comum de identificadores, guards de integridade, idempotência obrigatória nas mutações autenticadas de jogador/reprodução, auditoria estruturada e fila de mutações offline no cliente.

O banco real foi atualizado para `user_version=3`. As migrations 1–3 são aditivas para o banco existente. O baseline só é executado em banco vazio; o banco legado é validado e registrado como baseline sem executar DDL inicial nem seeds sobre os dados existentes.

## Arquivos alterados ou criados

- Banco e migrations: `server/src/database/database.js`, `server/src/database/migrationRunner.js`, `server/src/database/migrations/001_legacy_schema.js`, `002_phase1_foundations.js`, `003_integrity_guards.js`, `migrations/index.js`.
- Segurança e validação: `server/src/security/permissions.js`, `server/src/middleware/authorizePermission.js`, `server/src/middleware/authMiddleware.js`, `server/src/validation/requestValidation.js`, `server/src/routes/adminRoutes.js`.
- Idempotência e auditoria: `server/src/middleware/idempotency.js`, `server/src/services/auditService.js`, `server/src/app.js`, rotas de jogador e reprodução.
- Operação: `server/scripts/backup-db.js`, `restore-db-copy.js`, `set-admin-role.js`; scripts registrados em `server/package.json`.
- Cliente/offline: `client/src/lib/http.ts`, `dragon-one-api.ts`, `offline-queue-core.ts`, `offline-queue.ts`, `offline-queued-error.ts`, `offline-store.ts`; telas de painel, ilha, reprodução e ovos dão feedback explícito quando uma mutação foi enfileirada.
- Testes: `server/test/phase1-foundations.test.js`, atualizações nos testes backend de reprodução/habitat, `client/test/offline-queue.test.mjs` e atualizações de API/HTTP.
- Documento mestre atualizado para v1.4 com adendo 20.

## Migrations

1. `legacy-schema-baseline`: schema inicial para banco vazio; inclui as tabelas e seeds iniciais atuais.
2. `phase1-foundations`: `admin_role_assignments`, `idempotency_keys`, `audit_events` e `sync_outbox`.
3. `integrity-guards`: triggers para impedir inventário negativo, capacidade não positiva, progresso inválido, habitat de outro jogador, pais de reprodução de outro jogador e pais em reprodução ativa concorrente.
4. `immutable-audit-events`: bloqueia `UPDATE` e `DELETE` na trilha append-only. Eventual expurgo precisa de política D-24 e migration/procedimento explicitamente controlado.

O runner grava versão, nome e checksum. Qualquer checksum divergente interrompe a inicialização. O adoption path valida tabelas/colunas esperadas e `foreign_key_check`. Não existe downgrade destrutivo; recuperação depois de commit é por migration corretiva ou restore isolado.

## RBAC e auditoria

Os papéis de D-20 são `principal_admin`, `events_admin`, `moderator` e `viewer`. As permissões atuais estão centralizadas em `permissions.js`. `GET /api/admin/permissions` verifica autenticação e `admin.read`. O middleware consulta atribuições vigentes em cada chamada, então revogação não depende da expiração do JWT.

O valor legado `players.role='admin'` não recebe novos privilégios automaticamente. O script local `admin:set-role` exige operação grant/revoke, ID de jogador e `--confirm-role-change`; registra evento de auditoria. Nenhuma conta foi promovida durante este ciclo.

Mutations de jogador/reprodução são auditadas com ator, ação, entidade, resultado, correlation ID e status; detalhes guardados não copiam corpo completo nem tokens. A retenção e expurgo continuam pendentes de política aprovada alinhada a D-24.

## Idempotência e offline

Mutações autenticadas protegidas exigem `Idempotency-Key`; chave repetida com o mesmo hash da requisição devolve a resposta anterior e não repete o efeito. Reutilização com payload/rota diferente retorna `409`; ausência retorna `428`. As tabelas de idempotência e outbox do servidor são atualizadas quando a resposta é finalizada.

O cliente cria uma chave para cada nova mutação e permite que chamadores forneçam chave estável. Quando a rede falha, guarda chave, método, caminho e payload por jogador, sem gravar o token; informa que a ação está pendente. Uma leitura autenticada bem-sucedida inicia envio sequencial da fila com as chaves originais. O servidor continua autoridade e pode rejeitar uma ação após reconexão.

Armazenamento: localStorage na Web; SecureStore no Android. A tentativa de instalar `expo-sqlite` compatível com SDK 58 não pôde terminar porque o ambiente tinha rede desabilitada; o manifesto foi restaurado para não deixar dependência incompleta. SecureStore é suficiente para a fila pequena atual, mas não foi validado em build/dispositivo e não substitui uma base local escalável para cache extenso.

## Backups e estado do banco

- Pré-migration: `backups/dragon-one-phase1-pre-migration-20261224.sqlite`, 135168 bytes, SHA-256 `489E935DF83EC7CE47396A5CAA8702B49EB4C4850B6F2C982FDDC0670763B7CE`.
- Pós-migration: `backups/dragon-one-phase1-post-migration-20261224.sqlite`, 204800 bytes, SHA-256 `0ABCC3894C7E5D063700C104150EC2C43D5E807D05AFE7CB13C5B95D7FCB7E84`.
- Ambos passaram `PRAGMA integrity_check` (`ok`) e `PRAGMA foreign_key_check` (zero violações). Restore foi ensaiado em cópia temporária, nunca sobre o banco real.
- O banco após migration está em `user_version=4`, com migrations 1–4 registradas; as contagens observadas após a atualização incluem 2 jogadores, 4 dragões e 6 receitas.

## Decisões técnicas adotadas

- Baseline antigo adotado sem reaplicar schema ou seeds aos dados existentes.
- Conta legada `admin` não promovida automaticamente; provisionamento exige comando local explícito.
- Revogação feita por consulta atual de papéis no backend.
- Migrations não usam `down` para apagar dados; rollback após commit é restore verificado ou migration corretiva.
- Idempotência é obrigatória nas mutações autenticadas de jogador/reprodução; cadastro/login público não usa a store por não haver ainda identidade autenticada.
- A fila offline persiste operações pendentes com o relógio local apenas como ordenação; regras, elegibilidade e resultado são decididos pelo servidor.
- Nenhuma curva, preço, odds, limite ou regra de produto foi criada nesta fase.

## Testes e resultados

- `server`: 27/27 testes aprovados. Inclui baseline novo, adoção de legado sintético, RBAC grant/revoke e efeito imediato, restrições SQLite, auditoria append-only, retry idempotente, chave ausente, conflito de chave e backup/restore.
- `client`: 48/48 testes aprovados. Inclui envio da chave, persistência da outbox, não persistência do token, sync com a mesma chave e preservação da operação quando continua offline ou em reconciliação.
- `client`: `tsc --noEmit` passou.
- `client`: `expo lint` passou sem erros.
- `client`: `expo export --platform web` e `expo export --platform android` passaram e geraram bundles; não são builds APK nem testes instalados.
- Testes escreveram apenas em bancos e diretórios temporários. O hash do banco real só mudou quando as migrations foram aplicadas após backup verificado.
- Não foi realizado build Android, ensaio em dispositivo físico/emulador, E2E UI, stress de outbox nem verificação de storage em reinício do app.

## Riscos e pendências antes da FASE 2

1. Verificar armazenamento SecureStore e sincronização em build Android instalado; definir uma persistência local SQLite caso o tamanho/volume real da outbox exija.
2. Definir retenção/expurgo para `idempotency_keys`, `sync_outbox` e `audit_events`, e documentar acesso/backup compatíveis com D-24.
3. Observar e reconciliar chaves deixadas em `processing` após crash entre commit da ação e finalização da resposta; não executar automaticamente sem idempotência confirmada.
4. Ainda não há cache offline de todas as leituras, resolução de conflitos de domínio nem interface de fila rejeitada. A outbox e a persistência local formam o fundamento, não a experiência offline completa do jogo.
5. O papel `principal_admin` não foi provisionado para nenhum usuário; não foi indicado ID de proprietário e nenhum acesso foi concedido.

**Próxima etapa:** validar build/armazenamento Android e estabilizar o comportamento de reconexão. Só então iniciar a FASE 2 seguindo D-01, D-02 e D-10, deixando parâmetros de construção e expansão configuráveis até definição apropriada.
