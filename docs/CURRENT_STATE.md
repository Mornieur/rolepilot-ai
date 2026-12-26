# Current State

## Rodada pós-Fase 3 (2026-12-23)

Base: `186736b`, o commit que estava em produção, `main` e `develop`. Sem migration, cron ou cadastro em produção.

- **Navegação e carregamento:** esqueletos por rota, indicador no menu, tela de erro com nova tentativa e respostas menores na Caixa e em Vagas (paginada, 50 por página). A falha de clique não foi reproduzida em produção, por falta de sessão. A causa provável, vista localmente, é latência sem retorno visual com respostas grandes.
- **Decisões:** cada decisão tem o controle que a desfaz. Desfazer a candidatura preserva o acompanhamento e pede confirmação.
- **Importação de PDF:** leitura por posição do texto (uma ou duas colunas, listas, títulos), prévia, cancelamento, troca e confirmação antes de substituir. Erros distintos para inválido, grande, protegido, sem texto e leitura incompleta.
- **Exportação de PDF:** caracteres invisíveis viravam “?”; agora são removidos, e o que a fonte não tem é avisado. Listas usam “•” de verdade, linhas não são mais coladas e o espaçamento foi corrigido.
- **Currículo da vaga:** gerar, revisar, desfazer a edição e baixar o PDF. Causas de falha reproduzidas com Gemini simulado: resposta cortada e recusa por deslizes inofensivos (ADR-008). Não há confirmação de qual delas ocorreu em produção.
- **Currículo como última etapa (2026-12-25):** o botão só libera com a análise de IA salva e a pesquisa da empresa concluída; as duas ajudam a escolher o que destacar, sem virar texto do currículo (ADR-008). Empregos e cursos com data mantêm a ordem do currículo-base. O PDF abre com o nome da pessoa, destaca cargo e período e ficou mais compacto. Se a pesquisa de uma empresa falhar sempre, o botão continua travado: a saída para esse caso é decisão pendente.
- **Revisão do app inteiro (2026-12-25):** a sessão é renovada no `proxy.ts` quando o token de 1 h vence, e o login volta para a página pedida (`next`, só caminho interno); formulários não perdem o que foi digitado quando há erro; os filtros da Caixa ficam no endereço; datas no fuso de São Paulo; o alerta do Telegram abre primeiro o RolePilot e não repete vaga já decidida; excluir empresa ou perfil avisa tudo o que apaga; CPF, RG, endereço, nascimento e telefone do exterior não vão ao Gemini; entidade HTML inválida não derruba mais a coleta de uma empresa. **Pendentes:** alerta perdido quando a coleta falha no meio, trava contra pesquisa simultânea, vagas abertas de empresa pausada e `revoke` em duas funções SQL.
- **Botões e fluxo (2026-12-25):** “Ver vaga” é a ação principal dos cartões; a página da vaga mostra as quatro etapas e termina em “Candidatar-se”; nomes iguais para a mesma ação em todas as telas; Perfis e Empresas começam pela lista. No Diagnóstico, modelo de trabalho e senioridade mostravam sempre 0%. Decisões em `docs/design/DESIGN_SYSTEM_DECISIONS.md`.
- **Privacidade:** em currículo sem `# `, nome e contato iam ao Gemini. Agora o cabeçalho fica fora e, no restante do texto, nome e contato viram marcadores antes do envio (`resume-privacy.ts`), sem mudar o currículo gerado. O nome é reconhecido pelo formato da linha e pelo nome da conta; um nome fora do padrão, longe do topo e diferente do da conta ainda pode passar.
- **Sair:** encerra no Supabase Auth a sessão deste aparelho e apaga os cookies; antes só apagava os cookies.
- **Análise e entrevista:** recomendação e resumo primeiro; depois pontos fortes, lacunas e riscos, e preparação.
- **Descoberta:** sugestões de empresas e captura de publicações do LinkedIn (`docs/INTEGRATIONS.md`).
- **Segurança:** cabeçalhos contra iframe e detecção de tipo em `next.config.ts`. Não há CSP de scripts. Em 2026-12-24, `npm audit` foi de 22 alertas para 0, só com mudanças no lockfile. O `npm audit fix` do npm 10.9.3 falha com `edgesOut`: use `npx npm@11 audit fix --package-lock-only` e, depois, `npx npm@10.9.7 install --package-lock-only`, senão o `npm ci` do npm 10 recusa o arquivo.
- **Produção:** `2610fac` publicado em 2026-12-24.
- **Testes:** `e2e/audit.spec.ts` percorre todas as telas em celular e desktop, nos dois temas, com axe e rolagem horizontal.

## Auditoria 2026-12-07 (Claude Code)

- `develop` == `main` == `origin/develop` em `3709f0e` (18/08/2026). WIP não commitado: recuperação de senha (`/forgot-password`, `/reset-password`, `proxy.ts`) e seção 9 do `AGENTS.md`.
- Validação: typecheck ✅, lint ✅, build ✅ (17 rotas), diff-check ✅, testes 333/334 ✅. A falha é do teste WIP `password-reset-request-form.test.tsx`: timeout por `vi.useFakeTimers()` + `waitFor`. Format ❌ em `AGENTS.md` e `password-reset-request-form.tsx`. `npm audit`: 22 (2 críticas, incluindo `next` direto → fix em 16.5.1).
- **Testes no Windows:** rodar a partir de `C:\...` com C maiúsculo. Com drive minúsculo (`c:\`, padrão do terminal do VS Code), todas as 77 suítes falham com “Vitest failed to find the current suite”.
- Lacunas para o fluxo completo: só a fonte Greenhouse; perfil sem currículo/experiência; sem geração de currículo, carta ou respostas; acompanhamento limitado ao status `applied`; um único chat Telegram global.
- Não verificado: migrations aplicadas no remoto, deploy Vercel, execuções recentes do GitHub Actions e smoke test autenticado (sem `gh`/`vercel`/`supabase` CLI; credenciais não usadas).
- **Atualização da E0 (2026-12-07):**
  - **Coleta agendada parada.** O workflow está `disabled_inactivity` desde 2026-10-18 (detalhes e evidências em `docs/INTEGRATIONS.md`).
  - Produção na Vercel no `3709f0e`.
  - Recuperação de senha (WIP, ainda não commitado):
    - O teste com fake timers foi corrigido.
    - Corrigido um defeito do `?code=`: em dev, o StrictMode trocava o código duas vezes e a tela mostrava “link inválido”.
    - O reset agora aceita `token_hash` + `verifyOtp({ type: 'recovery' })`, o caminho recomendado pelo Supabase para PKCE. O `?code=` só funciona no mesmo navegador que pediu o link.
  - Validação: DoD inteiro verde (format, 340/340 testes, typecheck, lint, build, diff-check).
  - `npm audit` segue com 22 vulnerabilidades. Os advisories do `next` vão até `<=16.4.4`, então a menor correção é a 16.4.5; o upgrade não foi aplicado.
- **E0, segunda rodada (2026-12-07):**
  - `next` e `eslint-config-next` atualizados para 16.5.1 (autorizado). O audit caiu de 22 para 20 alertas, sem nenhum do `next`. Restam alertas transitivos (1 crítico: `cross-spawn`, de desenvolvimento) que se resolvem com `npm audit fix`, ainda não autorizado.
  - DoD verde com a 16.5.1 (340/340 testes; build OK).
  - Workflow agendado reativado; o primeiro run novo está pendente.
  - Pendentes: MCP Supabase/GitHub (aprovação; `GITHUB_PAT`); template de reset (exige SMTP grátis e depende do deploy com `token_hash`); teste com e-mail real (adiado para depois do deploy).
- **E1 (2026-12-07, branch `feat/e1-job-discovery`; PR pendente de revisão):**
  - **Greenhouse:** nenhum código de fonte novo. O cadastro agora aceita a URL do board (`boards.greenhouse.io/<board>`, `job-boards.greenhouse.io/<board>`, `boards-api…/v1/boards/<board>`) ou o identificador puro. Lista verificada de empresas-alvo em `docs/INTEGRATIONS.md`; nenhuma empresa foi cadastrada em produção.
  - **InHire:** adaptador implementado (`src/features/job-sources/inhire/`) com host fixo `api.inhire.app`, tenant validado, timeout de 10 s, `redirect: 'error'`, limite de 150 vagas e detalhe por vaga. Uma resposta incompleta (detalhe falho, item malformado ou lista truncada) nunca conta como ausência confirmada: a coleta não avança o fechamento nesses casos. Entra na prévia, na coleta manual e na agendada. Leitura real pelo adaptador: `cora`, 5/5 vagas, completa.
  - **Captura manual (LinkedIn/Indeed/outros):** página `/jobs/manual`. A pessoa cola link e texto; o RolePilot não faz requisição a esses sites. A vaga pertence a um perfil (`owner_profile_id`), fica fora da coleta e do fechamento por ausência, e aparece em avaliação, insights, caixa, oportunidade e decisões só para esse perfil. Reenviar o mesmo link atualiza a mesma vaga.
  - **Migration `202612070001_job_sources_and_manual_jobs.sql`:** validada num Postgres descartável (PGlite 0.6.2, todas as 13 migrations em ordem, sobre uma vaga Greenhouse já existente): 19/19 verificações de restrição, índice único, RLS por usuário/admin e cascata. **Não aplicada no remoto.** O código desta branch exige a migration antes do deploy.
  - Validação: format (exceto o `.claude/settings.local.json` local e ignorado), 417/417 testes em 85 arquivos, typecheck, lint, build (18 rotas) e diff-check verdes.
  - `npm audit`: 19 alertas (9 altos), todos publicados depois da E0; o lockfile não mudou. Inclui dependências diretas (`zod <4.6.6`, `vitest <=4.1.10`, `styled-components`). Correção (`npm audit fix` ou upgrades) ainda não autorizada.
  - Cron: nenhum run agendado após a reativação (último em 2026-10-18T01:09Z; conferido em 2026-12-07T23:17Z).
- **Rodada de engenharia de testes (2026-12-07, branch `test/e2e-and-db-verification`):**
  - A E1 entrou na `develop` (PR #39, `fb51bf3`). Deploys lidos pela API pública do GitHub: **Preview** de `fb51bf3` com `success` às 23:21Z; a **Produção** continua no `3709f0e` (2026-08-18).
  - Não há evidência sobre a migration `202612070001` no remoto: o conector do Supabase respondeu "You do not have permission". Se o Preview usar o mesmo banco e a migration não estiver aplicada, as telas de vagas do Preview falham. A produção não é afetada.
  - Novos testes reproduzíveis (`docs/development/TESTING.md`):
    - Playwright (Chromium): 2 cenários de `/jobs/manual` contra o Supabase local.
    - pgTAP: 37 testes no runtime real do Supabase, com 1 `todo`.
    - Upgrade com dados anteriores à E1: 5 testes.
  - CI novo sem secrets (`.github/workflows/ci.yml`).
  - Achado: a política `job_user_statuses_owned` não restringe a decisão à vaga visível; correção pendente em migration própria.
  - Os tipos manuais do banco não divergem dos gerados. Investigação de dependências em `docs/development/DEPENDENCY_REVIEW.md`.
  - `npm audit`: 19 alertas, sem mudança com as novas devDependencies. As correções diretas cabem nos ranges atuais: `zod` 4.6.6, `vitest` 4.1.12 e `styled-components` 6.4.0. Ficam para uma PR própria.
- **Rodada de bibliotecas + currículo-base v1 (2026-12-07, branch `feat/e2-resume-and-libraries`, sobre `672dc5d`; PR pendente de revisão):**
  - Pacotes adotados, todos com uso real: `msw`, `@axe-core/playwright`, `react-hook-form`, `@hookform/resolvers`, `unpdf` (escolhido no lugar de `pdfjs-dist`) e `@react-pdf/renderer`. Detalhes, tamanhos e limitações em `docs/development/DEPENDENCY_REVIEW.md`.
  - Currículo-base em `/profiles/resume`:
    - A pessoa cola o texto ou importa um PDF com texto selecionável. A leitura acontece no navegador, sem upload e sem guardar o arquivo.
    - A prévia é editável, e nada é salvo sem confirmação explícita. O servidor revalida tudo e confere se o perfil pertence à conta.
    - O botão "Baixar PDF" gera o arquivo a partir da última versão salva.
  - **Migration `202612080001_candidate_resumes.sql`** (tabela com RLS por dono do perfil ou admin): aplicada só na stack local e coberta por pgTAP. **Não aplicada no remoto.** O código desta branch exige essa migration antes do deploy.
  - `z.toJSONSchema` agora gera o contrato de análise de vaga do Gemini, com equivalência ao v1 provada por fixture. O contrato do dossiê continua manual.
  - Tipos gerados do Supabase foram adotados para a tabela nova, e o CI verifica se divergem.
  - Validação:
    - format (exceto o `.claude/settings.local.json` local), 437/437 testes em 88 arquivos, typecheck, lint, build (19 rotas) e diff-check;
    - pgTAP 53 (1 `todo`), upgrade 5/5 e Playwright 5/5 com axe.
  - `npm audit`: 19 alertas, sem mudança.
  - Pendências registradas:
    - contraste do `Surface` do FeitozaUI no tema claro e o rótulo do botão de tema (problemas anteriores, listados em `TESTING.md`);
    - a política `job_user_statuses_owned` (`todo`).
- **E3 — Kit de candidatura (2026-12-07, branch `feat/e3-application-kit`, sobre `dd6106b`; PR pendente de revisão):**
  - A E2 entrou na `develop` pela PR #41 (`dd6106b`).
  - Na página `/opportunities/[jobId]`, o botão "Gerar kit de candidatura" gera, sob demanda:
    - currículo adaptado, com cópia e PDF (reaproveita o exportador da E2);
    - requisitos da vaga ligados a trechos do currículo;
    - carta curta;
    - respostas de formulário, com perguntas coladas pela pessoa.
  - Sem currículo-base, a página mostra o atalho para o editor e não chama o Gemini. O RolePilot não envia candidaturas.
  - Fidelidade (ADR-008):
    - O Gemini devolve só IDs de trechos do currículo e citações literais da vaga.
    - O servidor valida cada ID e cada citação e monta o texto apenas com linhas do currículo, trechos verificados da vaga, dados do banco e modelos fixos.
    - Perguntas pessoais (salário, disponibilidade, autorização de trabalho etc.) nunca vão ao modelo e ficam como "Precisa da sua resposta".
    - O cabeçalho do currículo (nome e contato) não é enviado. Nome e contato em outras partes são trocados por marcadores.
  - **Migration `202612090001_application_kits.sql`:**
    - cria o histórico por perfil e vaga, com impressão digital do currículo;
    - um gatilho exige vaga visível ao perfil, inclusive vagas manuais;
    - RLS de leitura para o dono ou admin; a escrita fica só no servidor;
    - uma trava por perfil e vaga, com token, e `request_id` único para reenvios e cliques duplos.
    - Aplicada só na stack local e coberta por pgTAP. **Não aplicada no remoto.**
  - Ordem de implantação no remoto (estado remoto não verificado): `202612070001` → `202612080001` → `202612090001`. O código desta branch exige as três.
  - `GEMINI_BASE_URL` (apenas loopback e fora de produção) permite o Gemini falso do E2E. Nenhuma chamada real ao Gemini foi feita.
  - Validação:
    - format (exceto o `.claude/settings.local.json` local), 476/476 testes em 91 arquivos, typecheck, lint, build (19 rotas) e diff-check;
    - pgTAP 75 (1 `todo`), upgrade PASS, tipos sem drift e Playwright 9/9 com axe no painel do kit.
  - `npm audit`: 19 alertas, sem mudança.
  - Pendências:
    - a política `job_user_statuses_owned` continua em aberto (`todo`) e não afeta o kit, que tem gatilho e RLS próprios;
    - na página de oportunidade há problemas de contraste anteriores à E3, por isso o axe cobre só o painel (`TESTING.md`).
- **E4 — Acompanhamento de candidaturas (2026-12-08, branch `feat/e4-application-tracking`, sobre `687f1b3`; PR pendente de revisão):**
  - A E3 entrou na `develop` pela PR #42 (`687f1b3`).
  - Marcar a decisão "Candidatada" abre uma candidatura do perfil (`job_applications`). Repetir não duplica e mudar a triagem depois não remove.
  - `/applications` ("Candidaturas"):
    - filtro por etapa com contagens e estado vazio;
    - etapas Candidatada, Entrevista, Proposta, Recusada e Desistência, com histórico datado;
    - "Desfazer última mudança", que funciona em pilha e registra um evento de correção;
    - notas editáveis em `job_user_statuses.notes`, até 2.000 caracteres;
    - links para a oportunidade, a vaga original e o kit da E3;
    - selo "Vaga encerrada".
  - `rejected` da triagem ("Não tenho interesse") não é a etapa Recusada, que indica recusa da empresa (ADR-009).
  - Candidaturas antigas (`applied` anterior à E4) entram pela migration com "Data da candidatura desconhecida". Nenhuma data existente representa a candidatura.
  - Corrigido: `saveStatus` apagava as notas a cada decisão.
  - **Migration `202612100001_application_tracking.sql`:**
    - corrige `job_user_statuses_owned`, que passa a exigir vaga visível ao perfil; um gatilho aplica a mesma regra a qualquer escrita, inclusive pela service role;
    - cria candidaturas e eventos só de acréscimo, com RLS só de leitura;
    - as funções de mudança e de desfazer, com trava de linha, `request_id` e etapa esperada, só podem ser executadas pela service role.
    - Aplicada só na stack local. **Não aplicada no remoto.**
  - Ordem de implantação no remoto (estado remoto não verificado): `202612070001` → `202612080001` → `202612090001` → `202612100001`.
  - Navegação: o header virou um menu lateral, com gaveta `<dialog>` no celular. Não aparece antes do login. Também entram skip link, `aria-current` e `lang="pt-BR"`, e o botão de tema virou um alternador acessível.
  - Validação:
    - format (exceto o `.claude/settings.local.json` local), 515/515 testes em 94 arquivos, typecheck, lint, build (20 rotas) e diff-check;
    - pgTAP 122, sem `todo`, upgrade PASS (pré-E1 e pré-E4) e tipos sem drift;
    - Playwright 11/11 com axe.
  - `npm audit`: 19 alertas, sem mudança.
  - Pendências:
    - concorrência real entre duas conexões não é testada; o pgTAP é sequencial e a trava `FOR UPDATE` é padrão;
    - o tema escuro pisca no primeiro carregamento, problema anterior à E4; um script antes da pintura exigiria `suppressHydrationWarning`, que o projeto proíbe;
    - contraste da página de oportunidade, anterior à E3.
- **E5 — Telegram por usuário (2026-12-08, branch `feat/e5-telegram-per-user`, sobre `b5ce6b6`; PR pendente de revisão):**
  - A E4 entrou na `develop` pela PR #43 (`b5ce6b6`).
  - `/settings` ("Configurações", grupo "Conta" do menu):
    - estados "Não vinculado" e "Vinculado desde {data}";
    - "Vincular Telegram" gera um deep link `https://t.me/<bot>?start=<código>`; o código tem 43 caracteres base64url, uso único e validade de 10 minutos, e só o hash sha256 fica guardado;
    - "Já iniciei, atualizar", sem polling, e "Desvincular" com confirmação.
    - O chat id nunca aparece.
  - Webhook `POST /api/telegram/webhook`:
    - confere `X-Telegram-Bot-Api-Secret-Token` antes de ler o corpo;
    - aceita só chat privado e responde no corpo (`sendMessage`).
    - O consumo do código é atômico no banco, com updates duplicados ignorados, e recusa o mesmo chat em outra conta.
  - O worker resolve, a cada tentativa, o chat do dono do perfil (ADR-010). Não há chat global nem fallback: `TELEGRAM_CHAT_ID` saiu do código. Os casos especiais:
    - sem vínculo: `skipped/recipient_not_linked`;
    - evento anterior ao vínculo atual: `skipped/created_before_link`;
    - na migration, os pendentes viram `skipped/created_before_link`, e os entregues são preservados.
  - Admin que vê outro perfil não recebe por ele. O teste de mensagem do admin vai ao chat vinculado do próprio admin.
  - **Migration `202612110001_telegram_per_user.sql`** (vínculos, códigos, updates processados, funções só para service role): aplicada só na stack local. **Não aplicada no remoto.**
  - Ordem de implantação no remoto (estado remoto não verificado): `202612070001` → `202612080001` → `202612090001` → `202612100001` → `202612110001`. Passo a passo em `docs/deployment/DEPLOYMENT.md`:
    - envs `TELEGRAM_BOT_USERNAME` e `TELEGRAM_WEBHOOK_SECRET`;
    - `setWebhook` uma vez;
    - remover `TELEGRAM_CHAT_ID` depois do deploy.
  - Validação:
    - format (exceto o `.claude/settings.local.json` local), 578/578 testes em 98 arquivos, typecheck, lint, build (22 rotas) e diff-check;
    - pgTAP 160, upgrade PASS (pré-E1, pré-E4, pré-E5) e tipos sem drift;
    - Playwright 14/14, com Telegram falso local e axe em Configurações.
  - `npm audit`: 19 alertas, sem mudança.
  - Garantia de entrega: continua "pelo menos uma vez". Quem desvincula entre a resolução do chat e o envio ainda pode receber aquela mensagem, uma janela de milissegundos.
  - Pendências:
    - um chat que bloqueou o bot vira `failed` após 3 tentativas, sem aviso na tela;
    - não há teste de concorrência com duas conexões reais;
    - digest diário fica para depois.
- Plano: `docs/DELIVERY-PLAN.md`. Integrações: `docs/INTEGRATIONS.md`. Agentes: `.claude/agents/`.

## Repository

- Sempre confirme a branch e o working tree com Git antes de continuar.

## Runtime provider

- Approved and current: Gemini Developer API (`@google/genai`, `GEMINI_API_KEY`, `GEMINI_MODEL`).
- OpenAI is removed.

## Implemented

Candidate profiles, target companies, Greenhouse preview, manual collection with deduplication, persisted jobs, deterministic filtering, manual structured Gemini analysis with persisted history, job actions, deterministic insights, and the FeitozaUI visual rollout are implemented. Insights resolves the authenticated user's authorized profile collection before accepting a `profileId` from the URL. Normal users can load only their own profile-derived Insights; admins may select all profiles. Unauthorized, missing, and invalid profile IDs use one controlled unavailable state and do not invoke the service-role Insights loader.

A interface inteira é em português do Brasil, inclusive estados vazios, erros, validações e rótulos acessíveis; código, rotas e valores internos seguem em inglês. A navegação principal expõe Início, Caixa, Avaliar vagas, Vagas, Adicionar vaga, Candidaturas, Perfis, Currículo, Empresas, Visão geral (rota `/insights`) e Configurações. A decisão de triagem `rejected` aparece como “Não tenho interesse”; “Recusada” é só a etapa de candidatura. No desktop o menu lateral pode ser recolhido; a escolha fica no cookie `rolepilot-sidebar`. `excludedSkills` pode ficar vazio e é persistido como uma lista vazia.

Não há ocorrência de `fdprocessedid` no código-fonte. Um aviso de hidratação contendo esse atributo deve ser investigado sem extensões do navegador antes de atribuí-lo ao RolePilot; não há `suppressHydrationWarning` como paliativo.

Interferência de extensão confirmada (2026-12-08): o aviso de hidratação no `<html>` com atributos `data-bry-content-script-bryweb*` vem da extensão de assinatura digital BRy (BRyWeb), que escreve no documento antes de o React hidratar. Em um perfil limpo do Chromium (Playwright, sem extensões), as 16 telas principais nos dois temas, em desktop e celular, não registram nenhum erro de console. Para testar localmente, use uma janela anônima ou restrinja o acesso da extensão a sites específicos.

Job actions are independent per profile and job pair. `new` means no explicit decision; persisted decisions are `saved`, `ignored`, `applied`, and `rejected`. Manual transitions are allowed. The dashboard has isolated per-profile counters. Notes are edited on `/applications` (E4).

Job decision controls submit explicit status values and immediately display the returned persisted state and concise feedback. The persisted choice also remains visibly selected after the request and on a server-loaded refresh. During a decision request, only the submitted control shows a Portuguese pending label. Insights preserves its selected collected/relevant scope through GET search parameters; the relevant scope is deterministic-only.

The evaluation route prioritizes compact compatible opportunities, with score, warnings, decision state, and Gemini state visible before expandable deterministic details. Rejected jobs are a secondary, on-demand diagnostic list. Evaluation loads per-profile decisions in one query and latest Gemini analyses for compatible jobs in one query; it does not cache mutable decisions or analyses. Saving a decision no longer revalidates and re-renders the full evaluation route because the action response already carries the persisted decision state.

`/inbox` is the daily, profile-scoped opportunity queue. It loads active persisted jobs, companies, and selected-profile decisions in three batch reads, evaluates and ranks in memory, and never writes on read or invokes Gemini. Only deterministic-eligible active jobs appear. The default view focuses on `new` and `saved`; `applied`, `ignored`, and `rejected` remain filterable. Priority is `excellent` (80+), `good` (70–79), then `review`; ordering is priority, newest `first_seen_at`, title, and id. A new opportunity is a decisionless job first seen within 24 hours. Telegram links target `/opportunities/[jobId]?profileId=…`.

## Not implemented

Automatic learning, Lever collection, and analytics are not implemented. Supabase Auth, ownership, RLS, and server authorization are implemented and production smoke-tested. Interactive routes use Supabase Auth; unauthenticated requests redirect to `/login`, and the temporary server-side HTTP Basic gate has been removed. Job actions do not trigger AI, notifications, or automatic applications.

## Scheduled collection foundation

Manual and scheduled collection share one server-side orchestration. GitHub Actions requests the protected scheduler route approximately hourly; it may be delayed. Production validation confirmed `workflow_dispatch` and a successful scheduled run persisted with `trigger=scheduled`, including new jobs. Collection runs are persisted, support partial failure, and enabled Lever configurations are safely skipped. Jobs close after three successful absences and reopen when seen again. Gemini and decisions are never automatic. Companies provides “Executar coleta agora” and a compact last-run status.

The scheduler workflow supports `workflow_dispatch` and uses only the repository-secret names `ROLEPILOT_SCHEDULER_URL` and `SCHEDULER_SECRET`. The collection route has a bounded 180-second server duration; the GitHub client has a separate 10-second connection timeout and 210-second total timeout. A database function atomically recovers only `running` rows older than five minutes as `failed` with `finished_at` populated, then attempts a new acquisition. Recent rows remain controlled overlaps, and the partial unique index still permits at most one running row. Migration `202608100001_collection_runs_and_job_lifecycle.sql` is applied and migration history is synchronized; `202608110002_acquire_collection_run_with_stale_recovery.sql` must be applied through the normal migration process. Manual and scheduled GitHub Actions collection against the real Supabase database are validated.

## Migrations

`202607290001_create_candidate_profiles.sql`, `202607290002_create_target_companies.sql`, `202607290003_create_jobs.sql`, `202608060001_create_job_user_statuses.sql`, `202608090001_create_job_ai_analyses.sql`, `202608100001_collection_runs_and_job_lifecycle.sql`, `202608100002_create_job_notification_events.sql`, `202608100003_expand_notification_error_classifications.sql`, `202608110001_auth_ownership_and_rls_foundation.sql`, `202608110002_acquire_collection_run_with_stale_recovery.sql`, `202608110003_opportunity_research_dossiers.sql`, `202608180001_atomic_opportunity_research_persistence.sql`, and `202612070001_job_sources_and_manual_jobs.sql` (E1), `202612080001_candidate_resumes.sql` (E2), and `202612090001_application_kits.sql` (E3), and `202612100001_application_tracking.sql` (E4), and `202612110001_telegram_per_user.sql` (E5). The last five are local only; their remote state is not verified.

## Notification foundation

Telegram is the first delivery channel: a dedicated protected worker handles bounded batches of pending events and records safe retry metadata. It does not call Gemini. Delivery is at-least-once because a successful provider response followed by a database persistence failure can be retried. Email, WhatsApp, Alexa, multi-channel routing, user configuration, authentication, and RLS remain future work.

The database-backed `job_notification_events` outbox creates profile-isolated `new_eligible_job` events only after new jobs persist successfully. Eligibility and priority are deterministic; score 80+ is `excellent`, 70-79 is `good`, and lower eligible scores are `review`. The unique profile/job/event constraint makes repeated collections idempotent. Explicit decisions `saved`, `ignored`, `applied`, and `rejected` create a skipped record rather than a candidate. No backlog, unchanged observation, update, Gemini result, provider payload, secret, or delivery channel is involved.

All persisted profiles are evaluated because this personal MVP has no active/enabled profile field, authentication, ownership, or RLS. Candidate-generation failures are recorded safely in the collection-run company result and do not undo successfully persisted jobs. Delivery workers and Telegram/email/Alexa remain future work.

## External integrations

Greenhouse e InHire são somente leitura até o salvamento explícito e entram na coleta agendada; Lever é ignorado. Vagas do LinkedIn, do Indeed ou de outros sites só entram por captura manual. A prévia normaliza descrições como texto simples; registros antigos que preservaram marcação precisam ser coletados novamente para ficar limpos. A coleta importa o painel publicado inteiro e a compatibilidade é calculada depois para cada perfil. Supabase stores product data. Gemini analysis is manual and advisory.

## Current milestone

Compact evaluation workflow and decision feedback after real-data manual smoke-test validation.

## Next approved milestone

No next milestone is approved in this document.

## Collection classification

## Notifications V1 — production validation and observability

`/insights/notifications` is admin-only and server-authorized before its data loads. It shows only safe Telegram configuration presence, exact pending/delivered/failed counts, latest event/attempt/success timestamps, and bounded recent outbox events. It never exposes Telegram credentials or chat identifiers.

The fixed Telegram integration test uses the existing server-only adapter and creates no job, matching result, decision, collection run, or outbox event. It has a per-admin one-minute cooldown. Normal `new_eligible_job` delivery remains separate.

The worker atomically leases a pending row before Telegram delivery using the existing persisted attempt count and last-attempt timestamp. Concurrent workers cannot send the same active lease; a 60-second expired lease is retried. The provider-acceptance/persistence-failure gap remains intentionally at-least-once.

Os resultados e o histórico de coleta contam “atualizadas” apenas quando o conteúdo
material normalizado da fonte muda. A renovação de `last_seen_at` e a manutenção ou
reativação de ciclo de vida são persistidas, mas contam como “sem alteração” quando o
conteúdo da vaga é o mesmo.

Opportunity Intelligence reliability adds atomic completion through local-only migration `202608180001_atomic_opportunity_research_persistence.sql`: dossier and sources commit together, and source-less/malformed/expired/contract-incompatible entries are normal cache misses. The cache fingerprint now includes centralized research contract component versions and resolved Gemini model; that same one model is persisted as `synthesis_model` for both sequential Gemini calls. The migration has not been applied remotely.

# Admin matching diagnostics

## Opportunity Intelligence V1

`/opportunities/[jobId]?profileId=…` resolves an authorized profile before derived loading and shows deterministic job evidence with no AI or retrieval. The explicit research action is the only Tavily/Gemini entry point. One Tavily retrieval pass feeds two sequential bounded Gemini structured calls (Company Intelligence then Candidate/Application Intelligence); cache hits call neither provider. The split follows manual contract-canary evidence that isolated sections pass but cumulative structured-output complexity fails. Opportunity Intelligence V1 is now verified end-to-end in production: VTEX and Wellhub dossiers persisted, reloaded, and rendered company intelligence, compensation, hiring information, preparation, and citations. The presentation requests concise pt-BR generated content and localizes internal states; it remains read-only on reload. Source-ranking refinement remains a future quality milestone. Local-only migration `202608110003_opportunity_research_dossiers.sql` adds profile-owned dossier/source persistence and has not been applied remotely.

`/insights/matching` is an admin-only, server-authorized, read-only diagnostic
surface. It evaluates the current persisted sample with the existing
deterministic matcher and profile-specific decisions, with bounded batch reads
and a controlled failure state. It does not invoke Gemini, learn, write, or
calibrate matching. A deployed authenticated admin smoke test remains needed
to record fresh production measurements.
