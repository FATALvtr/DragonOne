# Relatório de Consolidação das Decisões Aprovadas — `D-01` a `D-24`

**Data:** 2026-12-23  
**Escopo:** consolidação documental das decisões de produto (`D-01` a `D-12`) e das decisões de Gerenciamento de Eventos Históricos e Reprises — EVH (`D-13` a `D-24`) do Dragon One.  
**Natureza:** documento de rastreabilidade. Não implementa código, banco, migrations, dependências, telas ou configurações.

## 1. Situação documental

- `D-01` a `D-12` estão registradas como `APROVADAS` em 2026-12-23 na seção `16.1` do Documento Técnico Mestre, com detalhamento integral em `16.1.1`.
- `D-13` a `D-24` foram preservadas como `APROVADAS` em 2026-12-23 nas seções `16.2` e `19.14`, incorporadas pelo complemento documental EVH (Documento Técnico Mestre v1.3 e adendo `P` do relatório da FASE 0).
- As 12 decisões de produto foram registradas no adendo `Q` de `reports/RELATORIO_FASE_0_DRAGON_ONE.md`, que remete a este relatório para a matriz e as validações detalhadas; o snapshot histórico A–O foi preservado e o adendo `P` foi mantido com seu encaminhamento final ajustado, com o adendo `Q` prevalecendo sobre referências antigas a decisões pendentes e sobre o mapeamento anterior de numeração.
- A aprovação formaliza escolhas de produto. Ela não fixa parâmetros deixados configuráveis, não altera as classificações `CONFIRMADO`/`INFERIDO`/`PROPOSTO`/`DESCONHECIDO`, não converte módulos propostos em implementados e não autoriza o início da FASE 1.
- O módulo EVH permanece `PROPOSTO` e não implementado. A FASE 1 permanece condicionada à revisão documental e à autorização explícita do responsável.
- Nenhum código de servidor/cliente, schema, migration, banco, configuração ou dependência foi alterado por esta consolidação.

## 2. Matriz das 24 decisões aprovadas

| ID | Tema | Decisão aprovada (resumo fiel) | Status |
|---|---|---|---|
| D-01 | Mundo Normal e Mundo Antigo | Mundo Normal principal/inicial com ilhas, habitats, edifícios, fazendas, dragões, recursos e progressão; Mundo Antigo independente na mesma conta, com conteúdo, regras, desafios e atividades próprios, alternância, coleção de ambos e eventos em um ou ambos; conta/autenticação/perfil geral compartilhados e dados/regras separados; sem transferência automática; compartilhamento ou transferência exige regra explícita e validação backend. | APROVADA |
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
| D-13 | Fontes e classificação das informações | Registrar fontes e evidências; classificar informações como confirmadas, inferidas, propostas ou desconhecidas; material protegido somente com autorização/licença; cadastro manual sem documentação completa permitido com incertezas identificadas; histórico de versões preservado. | APROVADA |
| D-14 | Pausa de eventos e reprises | Admin pausa globalmente ou para jogadores determinados; progresso e contagem de tempo suspensos; retomada continua do ponto parado; registrar responsável, horário, motivo e retomada. | APROVADA |
| D-15 | Recuperação e downtime | Estados persistidos; recuperação automática após queda/reinício; recálculo pelo tempo real decorrido; sem duplicação de missões, progresso ou recompensas; registrar falhas/recuperações; inconsistência coloca a reprise em recuperação e bloqueia recompensas até validação. | APROVADA |
| D-16 | Participação em eventos e reprises | Abertura automática para elegíveis; requisitos configuráveis (nível, mundo, quantidade de dragões e outros); progresso individual persistido; entrada tardia se habilitada; participação automática ou por inscrição. | APROVADA |
| D-17 | Categorias de recompensa | Ouro, comida, gemas, moedas especiais, dragões, ovos, fragmentos, cartas, itens especiais, experiência, recursos específicos de cada mundo, construções, decorações e conteúdos desbloqueáveis; entrega validada pelo servidor; histórico/auditoria; antidup; quantidade/limite/estoque/requisitos configuráveis; bloqueio de recompensa inexistente/incompatível; reconciliação sem duplicar prêmios; mapeamento explícito na FASE 8B. | APROVADA |
| D-18 | Entrega automática ou resgate | Recompensas automáticas ou com resgate; consulta de disponíveis/resgatadas/expiradas; resgate por jogador e evento; transação segura no servidor; cliques repetidos, reconexões e concorrência não duplicam; registro de data, jogador, evento e resultado; admin configura prazo e regras para não resgatadas. | APROVADA |
| D-19 | Ranking | Individual, por equipe ou inexistente; pontuação calculada/validada pelo servidor; critérios e desempate configuráveis; abrangência global, por mundo ou por grupo; consulta de posição/pontuação; impedir manipulação e auditar alterações; encerrar e preservar histórico. | APROVADA |
| D-20 | Administração e segurança | Papéis administrador principal, administrador de eventos, moderador e consulta; somente autorizados criam/editam/publicam/pausam/encerram; permissões específicas para ações críticas; auditoria de toda ação administrativa; revogação imediata; autenticação reforçada com possibilidade de MFA; backend valida todas as permissões. | APROVADA |
| D-21 | Missões e eventos cooperativos/competitivos | Missões individuais, cooperativas ou competitivas; diárias, semanais ou específicas; objetivos globais compartilhados; progresso contabilizado pelo servidor; metas coletivas configuráveis; admin configura metas, etapas, requisitos e recompensas; impedir contabilização duplicada. | APROVADA |
| D-22 | Datas, fuso e DST | Servidor armazena UTC; admin escolhe o fuso do evento; jogador visualiza no fuso de sua experiência; tratar DST; agendamentos, pausas, retomadas e encerramentos usam o relógio do servidor; reinício não altera horários indevidamente. | APROVADA |
| D-23 | Offline e sincronização | Consulta de informações/progresso sincronizados; cache local de eventos, missões e recompensas; ações dependentes de validação pendentes até reconexão; servidor autoridade para pontuação, conclusão, elegibilidade e entrega; sincronização idempotente; confirmação ao jogador; eventos com prazo seguem relógio do servidor offline. | APROVADA |
| D-24 | Stack, privacidade e retenção | Manter Node.js/Express/SQLite integrados ao Expo/React Native; persistência preparada para evolução; apenas dados necessários; proteger dados e restringir acesso administrativo; conservação/exclusão conforme finalidade e lei; auditoria restrita; expansão/migração sem reconstruir o módulo. | APROVADA |

**Total:** 24 decisões aprovadas — 12 de produto (`D-01` a `D-12`) e 12 de EVH (`D-13` a `D-24`).

## 3. Validação de consistência

### 3.1 Mundos

- Confirmado que o Mundo Normal é o mundo principal e inicial.
- Confirmado que o Mundo Antigo é um mundo independente na mesma conta, com conteúdo e regras próprios; conta, autenticação e perfil geral podem ser compartilhados, mas os dados e regras de cada mundo permanecem separados.
- Confirmado que a arquitetura é extensível para novos mundos, sem alterar os existentes.
- Confirmado que não há transferência automática entre mundos; qualquer transferência ou compartilhamento exige regra explícita, origem registrada, validação e registro no servidor.
- Listas específicas de dragões, recursos, moedas e edifícios transferíveis, custos, requisitos, limites e políticas de conversão permanecem configuráveis e não foram fixados.
- Nenhuma funcionalidade de multi-mundo ou transferência foi tratada como implementada.

### 3.2 Sistemas de jogo

| Domínio | Decisões relacionadas | Validação |
|---|---|---|
| Catálogo de dragões, elementos, raridades, evolução e habilidades | D-05, D-06, D-11 | Escopo aprovado sem inventar estatísticas, curvas ou valores de referência. |
| Reprodução, ovos, incubação e eclosão | D-06 | Compatibilidade, receitas, tempos e probabilidades configuráveis; servidor autoritativo; histórico preservado. |
| Construções, habitats, ilhas, produção e recursos | D-10, D-07 | Custos, tempos, limites e expansão configuráveis; estados e validações de compatibilidade previstos. |
| Economia, inventário, cartas e fragmentos | D-07 | Itens, preços, estoques, limites e recompensas configuráveis; movimentações auditáveis e proteção contra duplicação/inflação. |
| Batalhas, arenas, ligas, torneios e desafios | D-04 | Regras gerais aprovadas; matchmaking e recompensas configuráveis; validação no servidor. |
| Amizades, alianças, visitas, presentes e privacidade | D-08 | Funcionalidades habilitáveis/desabilitáveis; permissões, privacidade, denúncias, moderação e auditoria previstas. |
| Missões, eventos, calendário e conquistas | D-09, D-11 | Progresso persistente/recuperável, regras configuráveis, proteção contra duplicação e administração prevista. |
| Administração, configurações e controle geral | D-12 | Painel separado, permissões, auditoria, correções com histórico e configuração sem edição de código. |

### 3.3 EVH e integração com as decisões de produto

- `D-13` a `D-24` foram preservadas e permanecem coerentes com `D-01` a `D-12`.
- O complemento EVH mantém **103 requisitos únicos**, **30 testes planejados** (`EVH-TST-001..030`), **12 riscos EVH** (`R-13..R-24`) e **12 decisões aprovadas** (`D-13..D-24`).
- O modelo EVH preserva histórico e versionamento, edições/versões imutáveis após publicação, reprises independentes, separação entre modelos operacionais e participação, recuperação após downtime, idempotência, auditoria, fuso/DST e escopo por mundo.
- As **14 categorias de recompensa de `D-17`** permanecem contempladas: ouro, comida, gemas, moedas especiais, dragões, ovos, fragmentos, cartas, itens especiais, experiência, recursos específicos de cada mundo, construções, decorações e conteúdos desbloqueáveis. Categorias sem adapter equivalente exigem contrato/mapeamento explícito na FASE 8B.
- O recorte offline de EVH segue `D-23`: cache local do que foi sincronizado, ações dependentes de validação pendentes até reconexão, sincronização idempotente, confirmação ao jogador e servidor como autoridade; eventos com prazo seguem o relógio do servidor.
- Segurança, privacidade e retenção seguem `D-24`; administração e permissões seguem `D-12` e `D-20`; ranking opcional segue `D-19`; relação com missões/eventos globais segue `D-21`.
- O EVH continua `PROPOSTO`, sem implementação, e depende da FASE 1 e das FASES 2–7/9/10 para integrações completas.

### 3.4 Roadmap e gates

| Fase | Dependências de decisão | Gate |
|---|---|---|
| FASE 1 | D-12, D-23 (recorte EVH) e D-24 | Aprovação do plano e autorização explícita; a aprovação conceitual não libera a fase. |
| FASE 2 | D-01, D-02, D-10 | FASE 1 concluída e parâmetros configuráveis definidos antes da implementação. |
| FASE 3 | D-05, D-07, D-11 | FASE 1 concluída e catálogos/curvas configuráveis definidos. |
| FASE 4 | D-06 | FASE 1 concluída e receitas/tempos/probabilidades configuráveis definidos. |
| FASE 5 | D-07 | FASE 1 concluída e parâmetros econômicos definidos. |
| FASE 6 | D-08 | FASE 1 concluída e políticas de privacidade/social definidas. |
| FASE 7 | D-04 | FASE 1 concluída e regras de matchmaking/recompensas definidas. |
| FASE 8A/8B | D-09, D-12, D-13..D-24 | FASES 1–7, contrato/mapeamento de recompensas e regras configuráveis definidos. |
| FASE 9 | D-01..D-03 e transferências explícitas | Multi-mundo e contratos de transferência validados, sem transferência automática. |
| FASE 10 | D-23, D-24 | Offline, retenção, privacidade, segurança, performance e publicação validados. |

## 4. Inconsistências, conflitos e pendências

### 4.1 Resolvidos

- **Numeração:** o mapeamento antigo que atribuía offline a `D-10`, backup a `D-11` e assets a `D-12` foi corrigido. A numeração vigente é: `D-10` construções/habitats/expansão; `D-11` progressão/experiência/conquistas; `D-12` administração/configurações/controle geral; `D-23` offline/sincronização; `D-24` backup/retenção/privacidade/segurança.
- **Referências históricas:** menções a `D-01..D-12` como pendentes nas seções A–O e no adendo `P` descrevem o snapshot anterior e estão expressamente ressalvadas pelo adendo `Q` e pela versão 1.3 do Documento Técnico Mestre.
- **Rastreabilidade:** o `ASSET-001` passou a referenciar `D-13` e `D-24` para preservação histórica, mídia autorizada, licença, atribuição, retenção, privacidade e segurança, mantendo os parâmetros específicos configuráveis.
- **Terminologia de EVH:** o recorte offline aprovado é o de `D-23`; não há autorização para offline-first irrestrito, progresso offline ou concessão local de recompensas.

### 4.2 Pendências e restrições remanescentes

- **Parâmetros configuráveis:** valores, probabilidades, preços, tempos, limites, fórmulas, catálogos, metas, recompensas específicas, requisitos, prazos, políticas de retenção e regras de conflito não foram fixados e não podem ser inventados como regras oficiais. Devem ser definidos antes da implementação da fase correspondente.
- **Classificações de evidência:** `CONFIRMADO`/`INFERIDO`/`PROPOSTO`/`DESCONHECIDO` permanecem distintos. Decisões aprovadas não transformam sistemas ausentes em implementados.
- **Licenciamento do acervo legado:** a política específica de licença, atribuição e uso de mídia do acervo ainda precisa ser definida antes de qualquer reutilização; o catálogo existente não foi alterado.
- **EVH:** permanece especificado como `PROPOSTO`; a FASE 8A/8B depende da FASE 1, das FASES 2–7 e dos contratos de recompensa/adaptação.
- **FASE 1:** bloqueada até autorização explícita do responsável; nenhuma implementação estrutural deve começar apenas com base nas decisões de produto.

### 4.3 Conflitos

- Não foi identificado conflito material remanescente entre as 24 decisões aprovadas e o Documento Técnico Mestre v1.3 após a correção da numeração e a ressalva das referências históricas.
- A ausência de parâmetros definidos e a existência de sistemas ainda não implementados são pendências de escopo/implementação, não contradições das decisões aprovadas.

## 5. Arquivos, integridade e resultados

### 5.1 Arquivos alterados/criados

- `reports/DOCUMENTO_TECNICO_MESTRE_DRAGON_ONE.md`: versão 1.3; decisões `D-01` a `D-12` integradas em `16.1`/`16.1.1`; `D-13` a `D-24` preservadas; matriz de sistemas, arquitetura, offline, roadmap, checklist, riscos, histórico, capítulo 19 e contagens atualizados.
- `reports/RELATORIO_FASE_0_DRAGON_ONE.md`: snapshot A–O e adendo `P` preservados; adendo `Q` adicionado com situação, ressalvas e encaminhamento, remetendo a este relatório para matriz, validações, pendências, arquivos e integridade.
- `reports/RELATORIO_CONSOLIDACAO_DECISOES_D01_D24.md`: este relatório consolidado.
- `reports/asset_catalog.json` e `reports/asset_catalog.csv`: mantidos sem alteração.

### 5.2 Integridade

- `103` requisitos EVH únicos; `30` testes planejados `EVH-TST-001..030`; `12` riscos EVH únicos `R-13..R-24`; `12` decisões EVH `APROVADAS`; `12` decisões de produto `APROVADAS`; total de `24` decisões `APROVADAS`.
- `D-17` mantém as 14 categorias de recompensa e o mapeamento explícito de adapters/contratos na FASE 8B.
- Banco existente preservado: SHA-256 `489E935DF83EC7CE47396A5CAA8702B49EB4C4850B6F2C982FDDC0670763B7CE` (inalterado em relação à auditoria da FASE 0).
- `git status --short` permanece restrito a `?? reports/`; nenhum arquivo rastreado de código, banco, configuração ou dependência foi alterado e nenhum commit foi criado.
- A suíte de testes da FASE 0 não foi reexecutada nesta consolidação porque não houve alteração de código; permanecem registrados os resultados históricos de 17 testes de backend e 42 testes de cliente aprovados na FASE 0.

## 6. Conclusão

As 24 decisões do Dragon One estão consolidadas e rastreadas: 12 decisões de produto (`D-01` a `D-12`) e 12 decisões de EVH (`D-13` a `D-24`), sem fixação de parâmetros configuráveis, sem invenção de regras oficiais e sem autorização de implementação ou da FASE 1. Pendências específicas permanecem registradas para definição antes das fases correspondentes, e o próximo passo permitido é a revisão documental e a decisão explícita do responsável sobre a FASE 1.
