# Revisão pós-lançamento — Fase 1 (dados corretos)

Data: 2026-12-08. Base: `develop` = produção `7399775`. Diagnóstico só em leitura (logs e SQL de
leitura no Supabase de produção, API pública da Greenhouse). Nenhum registro de produção foi
alterado e nenhuma coleta foi disparada.

## 1. Caixa, Avaliar vagas e Diagnóstico do matching indisponíveis

**Causa comprovada.** `listStatusesForJobs` lia as decisões com
`job_user_statuses?select=job_id,status&profile_id=eq.<perfil>&job_id=in.(<763 UUIDs>)`.

- **O que mostram os `edge_logs`:** três `GET /rest/v1/job_user_statuses` com query de 29.845 bytes
  (URL de 29.911), em 2026-12-08 às 23:15:49Z, 23:16:54Z e 23:21:47Z. Todos responderam
  `400 text/plain` em cerca de 5 ms.
- **O que mostram os `postgrest_logs`:** nenhum registro dessas requisições. O gateway recusou a
  URL antes de ela chegar ao PostgREST.
- **Reprodução local:** o gateway local faz o mesmo com 763 UUIDs, respondendo `414 text/plain`
  (28.312 bytes). Com 100 UUIDs responde `200`.

**O mesmo padrão em outros pontos:**

| Leitura                                                                                     | Problema                                                                                      |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| análises anteriores (`listLatestAiAnalysesForJobs`)                                         | `.in()` com todas as vagas elegíveis                                                          |
| vagas por ID (`listPersistedJobsByIds`, usada pelo cron e pelo diagnóstico de notificações) | `.in()` sem limite                                                                            |
| candidaturas                                                                                | `.in()` com candidaturas e vagas                                                              |
| `listPersistedJobs`, `listPersistedJobsByCompany`, contagens de decisões, Visão geral       | um único `select`: acima de 1.000 linhas o PostgREST devolve só a primeira página, sem avisar |

O corte de 1.000 linhas na coleta, em `listPersistedJobsByCompany`, faria uma vaga conhecida ser
inserida de novo e a coleta falharia na identidade única.

**Correção:**

- **Leitura por perfil:** decisões, análises, notas e kits são lidos pelo perfil, página por
  página (`src/lib/paged-reads.ts`), e cruzados com as vagas no servidor.
- **Ordem estável:** toda lista ordena por uma coluna única no fim e lê até uma página curta.
- **Candidaturas e diagnóstico de notificações:** usam o join do PostgREST pela chave
  estrangeira, na mesma requisição.
- **Cron:** recebe as próprias linhas inseridas pela coleta. Não relê as vagas por lista de IDs
  nem por janela de horário.
- **Cliente com a sessão da pessoa:** as leituras feitas em nome da pessoa usam
  `getSupabaseUserClient()`, com o RLS valendo. A `service_role` fica para o que não tem usuário
  (coleta e entrega de notificações) e para as páginas administrativas, com o motivo comentado no
  código.
- **Falhas por seção:** cada falha é registrada com operação, código e referência
  (`src/lib/diagnostics.ts`) e aparece só na seção afetada.

**Regressões:**

- **Testes unitários de volume:** cobrem 1.200 a 2.500 registros, com mocks que se comportam como
  o PostgREST (no máximo 1.000 linhas por resposta e `.in()` proibido). Falham no código de
  `develop` e passam com a correção.
- **E2E `e2e/volume.spec.ts`:** semeia 1.200 vagas e 300 decisões, com vagas manuais em dois
  perfis, e abre as três telas pelo gateway local real.

## 2. Vaga encerrada recomendada (Wellhub, Greenhouse `gympass`, job `8660517002`)

**Na fonte.** A API pública `GET boards-api.greenhouse.io/v1/boards/gympass/jobs/8660517002`
responde **404**. O board publica 72 vagas, e esta não está entre elas.

**No RolePilot:**

| Campo                     | Valor      |
| ------------------------- | ---------- |
| `is_active`               | `false`    |
| `last_seen_at`            | 2026-08-28 |
| `missing_successful_runs` | 261        |

**Causa:** a vaga **já estava encerrada no app**, mas Avaliar vagas listava todas as vagas do
perfil, sem filtrar as encerradas. Por isso ela aparecia com 100/100 e chamada de candidatura.

O `closed_at` dessa vaga é 2026-12-08 20:31Z, porque o código antigo regravava as vagas encerradas
a cada coleta. Essa regravação aumentava o contador e reescrevia `closed_at`, então a data real de
encerramento se perdeu.

- **Escala do problema:** as 136 vagas encerradas da Wellhub têm contador acima de 3.
- **Correção em produção:** a regravação já não acontece a partir de `7399775` (PR #48).
- **Dados históricos:** ficam como estão. Não há mudança de dados nesta rodada.

**Outras vagas do mesmo board:**

- **Ativas no RolePilot e ausentes da fonte:** 66 vagas. Destas, 63 estão com 2 ausências e 2 com
  1 ausência.
- **Encerradas no RolePilot e publicadas na fonte:** nenhuma.

Isso é o **atraso esperado da regra**: são 3 coletas completas consecutivas antes de encerrar. O
atraso fica maior porque o cron agendado do GitHub roda pouco (houve um intervalo de 18/10 a
08/12). Essas vagas encerram na próxima coleta completa. Até lá, aparecem como "Em verificação:
ausente da última coleta completa".

**Na interface:**

- **Avaliar vagas:** só vagas ativas por padrão, com a contagem de encerradas e o link
  "Mostrar encerradas". Encerradas aparecem numa seção de histórico, sem decisão nem análise nova.
- **Página da oportunidade:** aviso "Encerrada na fonte" e nota "com os dados salvos". Decisão,
  notas, kits, pesquisas e candidaturas continuam visíveis.
- **Sem nova chamada de candidatura:** sem botões de pesquisa da empresa, kit novo ou candidatura,
  e o servidor também recusa pesquisa (`job_closed`), kit novo e análise manual do Gemini para vaga
  encerrada. Nenhuma
  chamada ao Tavily ou ao Gemini acontece.

**Regra preservada:** só uma resposta completa da fonte conta como ausência. Erro transitório,
paginação parcial ou timeout não contam. O app nunca verifica a fonte ao abrir uma tela.

## 3. Análise manual do Gemini em inglês

**Causa:** as instruções (`src/features/ai-job-analysis/prompt.ts`) não pediam idioma. Com
instruções e descrição em inglês, a resposta vinha em inglês. Além disso, o fingerprint considerava
só a entrada, então uma análise antiga continuava aparecendo como "atual".

**Correção:**

- **Contrato `analysis-v2-pt-BR`:** pede pt-BR em todos os campos gerados, preserva nomes,
  tecnologias e citações literais da vaga, e separa as preferências do perfil do que a vaga pede.
  O perfil não é tratado como experiência comprovada e nenhum currículo é enviado neste fluxo.
- **Versão no fingerprint:** a versão do contrato entra no fingerprint. Uma análise da versão
  anterior aparece como "versão anterior (pode estar em inglês)", continua salva e oferece
  "Reanalisar em português", que só roda por ação explícita.
- **Dossiê e kit:** o dossiê já pedia pt-BR. O kit não gera texto livre, só seleciona trechos do
  currículo e citações literais da vaga.

**Limite da verificação:** os testes cobrem o contrato com mocks. O texto que o modelo real
devolve não foi validado nesta rodada, porque isso exige uma chamada real ao Gemini autorizada.

## 4. Cobertura de fontes (frente própria, fora das fases)

Contagem em 2026-12-08, em vagas ativas confirmadas, ou seja, presentes na última coleta completa:

| Empresa          | Ativas confirmadas | Título front-end | Full-stack |
| ---------------- | -----------------: | ---------------: | ---------: |
| iFood            |                 79 |                0 |          0 |
| Wellhub          |                 73 |                0 |          0 |
| VTEX             |                 28 |                1 |          0 |
| Wildlife Studios |                 12 |                0 |          0 |
| Nubank           |                  0 |                0 |          0 |

**Conclusão:** uma Caixa quase vazia para o perfil Front-end é falta de vagas de front-end nas
fontes monitoradas, não descarte indevido do matching. A Nubank não traz nenhuma vaga, e o
identificador do board precisa ser revisto. O próximo passo é ampliar as empresas monitoradas com
vagas de front-end, sem relaxar o filtro.

## 5. Inventário das rotas autenticadas

| Rota                                                                  | Antes                                                                                 | Fase 1                                                                      |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `/` (Início)                                                          | dados fictícios misturados; texto falso "a coleta ainda não está ativa"               | números reais com universo explícito; perfil do endereço; falha por seção   |
| `/inbox`                                                              | 400 do gateway com mensagem genérica                                                  | leitura por perfil; falha com código e referência                           |
| `/jobs/evaluate`                                                      | um `catch` único; encerradas misturadas                                               | ranking, decisões e análises em seções; encerradas à parte                  |
| `/insights/matching`                                                  | 400 do gateway; universo sem vagas manuais                                            | mesmo universo da Caixa; encerradas fora do cálculo                         |
| `/insights`                                                           | `select` único (corte em 1.000 linhas)                                                | decisões lidas por completo com a sessão da pessoa                          |
| `/applications`                                                       | `.in()` com IDs de candidaturas e vagas                                               | join pela chave estrangeira e leituras por perfil                           |
| `/opportunities/[jobId]`                                              | vaga encerrada sem aviso claro; pesquisa e kit liberados                              | aviso "Encerrada na fonte"; histórico preservado; sem pesquisa nem kit novo |
| `/companies`, `/companies/[id]/jobs-preview`                          | não-admin caía na tela de erro; falha na última coleta aparecia como "nenhuma coleta" | estado de permissão; falha mostrada como falha                              |
| `/insights/notifications`                                             | releitura por lista de IDs                                                            | join pela chave estrangeira (admin, `service_role` justificada)             |
| `/jobs`, `/jobs/manual`, `/profiles`, `/profiles/resume`, `/settings` | leituras pequenas, por perfil                                                         | sem mudança nesta fase                                                      |

## 6. Onde a `service_role` continua, e por quê

| Ponto                                                     | Motivo                                                                                   | Autorização no servidor                                                     |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| coleta e entrega de notificações                          | rodam sem pessoa logada (cron)                                                           | segredo do agendador                                                        |
| `/companies`, `/insights/notifications`, prévia de vagas  | páginas de administração que cobrem todos os perfis                                      | `role = admin`; quem não é admin vê o estado de permissão                   |
| `/opportunities/[jobId]` (vaga, decisão, empresa, dossiê) | as funções de leitura ainda não recebem o cliente da sessão; fica para a próxima fase    | perfil só entre os da pessoa e `isJobVisibleToProfile` antes de ler o resto |
| lista de empresas monitoradas                             | tabela legível por qualquer pessoa logada; a função ainda não recebe o cliente da sessão | nenhum dado por perfil                                                      |

`listManualJobsForProfile` continua sem paginação: uma pessoa não chega a 1.000 vagas manuais.

## 7. O que não foi verificado nesta rodada

- **Saída real do Gemini em pt-BR:** os testes usam mocks; não houve chamada real autorizada.
- **Encerramento das 63/66 vagas da Wellhub em produção:** depende da próxima coleta completa.
- **Execução agendada:** depois de reativar o workflow, nenhuma execução agendada nova apareceu
  até 23:46Z de 2026-12-08. Ficam pendentes a duração abaixo de 180 s, a recuperação do registro
  preso e um evento de notificação elegível.
- **Capturas "antes":** não foram geradas renderizando `develop`. A evidência "antes" são os
  `edge_logs` de produção e os testes de volume, que falham no código de `develop`.
- **Leitores de tela reais:** o axe cobre WCAG 2.1 A/AA nas telas alteradas, nos dois temas, no
  desktop. NVDA e VoiceOver não foram testados.

## 8. Fase 2 — filtro e matching (branch `feat/matching-filter-groups`)

Base: `develop` `d11321f`, que já contém a Fase 1 (PR #49). Não há dependência pendente.

**O que mudou no matching** (`src/features/job-evaluation/evaluate.ts`):

| Antes                                                     | Agora                                                                                                                                                                                                  |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| "Front-end" e "Frontend" eram termos diferentes           | grafias do mesmo termo contam como iguais (Front-end/Frontend/Front end, Back-end, Full stack, React.js, Next.js, Node.js, Vue.js, TypeScript, JavaScript). A lista é genérica e não tem dado pessoal. |
| Tech Lead, Manager, Head e Director contavam como "staff" | `staff` (Staff/Principal), `lead`, `manager` e `head` são níveis separados                                                                                                                             |
| senioridade só mudava a nota                              | continua assim por padrão. Com "Descartar vagas de outra senioridade", vira filtro. Vaga sem senioridade no título nunca é descartada por isso                                                         |
| remoto era só remoto                                      | "Só remoto elegível para o Brasil" descarta remoto restrito a outro país. Se o país não aparece, a vaga fica com um aviso                                                                              |
| cobertura mínima fixa em 50%                              | configurável por perfil (0 a 100%, padrão 50%)                                                                                                                                                         |
| motivos de descarte contavam a mesma vaga várias vezes    | "Motivo principal de descarte": cada vaga conta uma vez e a soma bate com o total de descartadas. A lista de todos os bloqueios continua no Diagnóstico                                                |

**Perfil.** Os campos ficam em três grupos: Obrigatório (descarta), Preferido (soma pontos) e
Excluir (descarta).

- **"Ver impacto":** calcula, sem salvar, quantas vagas ativas ficariam compatíveis, quantas
  entram, quantas saem e os descartes por motivo principal.
- **Leitura:** usa a sessão da pessoa. O RLS impede ver o perfil de outra pessoa.
- **Formulário:** o cálculo não envia o formulário, para o React não apagar as edições ainda não
  salvas.

**Migração local** `202612120001_matching_filter_groups.sql`, não aplicada em produção:

- **Colunas novas:** `seniority_blocking` (padrão false), `remote_scope` (`any` ou `brazil`, padrão
  `any`) e `required_coverage_percent` (0 a 100, padrão 50).
- **Comportamento existente:** os padrões mantêm o matching de hoje.
- **Perfis que aceitavam `staff`:** ganham `lead`, `manager` e `head`, para continuar recebendo as
  mesmas vagas. A pessoa pode desmarcar depois.

**Testes:**

- **pgTAP:** formato, padrões, restrições e RLS.
- **Upgrade:** cenário pre-Phase 2.
- **Vitest:** motor, schema, mapper, agregações, formulário e ação de impacto.
- **Playwright:** `e2e/profile-filters.spec.ts`, com axe.
- **Falham sem a mudança:** os 6 testes novos do motor, e o teste do formulário que pega o reset.

**Ajustes depois da revisão independente:**

- **País da vaga remota:**
  - O local da vaga decide primeiro, então "Remote - US (anywhere in the US)" conta como restrito.
  - Uma menção ao Brasil na descrição não vale contra um local em outro país.
  - Outros países da América Latina geram aviso, não descarte.
- **Senioridade:** "Lead Generation" não conta mais como Tech Lead.
- **Mensagem de remoto:** a mensagem ficou correta para a vaga remota restrita que também oferece outro
  modelo aceito.
- **Formulário de perfil (revisão de UX):**
  - A Senioridade tem um grupo próprio, porque só descarta quando a opção está marcada.
  - O resultado de "Ver impacto" passa a mostrar "Desatualizado" quando um filtro muda depois do
    cálculo.
  - Há uma região `role="status"` única, sempre montada.
  - Os números mostram o universo: "N de M" e "hoje, com o perfil salvo".
  - As dicas ficam ligadas aos campos por `aria-describedby`.
- **E2E de perfis:** não depende mais do total de vagas do banco local.
- **Fica para a Fase 3** (registrado na revisão de UX):
  - marcar visualmente os campos exigidos;
  - decidir se "Localizações" continua obrigatória;
  - alvos de toque de 24 px;
  - estados dos botões;
  - simplificar as bordas aninhadas do formulário.
