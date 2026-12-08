# Plano de finalização

Criado em 2026-12-07. Está organizado por fluxos utilizáveis. As complexidades são estimativas, não compromissos. Cada entrega segue WORKFLOW e DEFINITION_OF_DONE, numa branch própria a partir de `develop`.

## Definição de “finalizado”

Maria e Flávia usam o RolePilot diariamente sem intervenção técnica. O fluxo completo:

1. O perfil tem preferências e um currículo-base.
2. A coleta horária cobre as fontes onde estão as vagas brasileiras.
3. A caixa diária mostra vagas ranqueadas e chega uma notificação no Telegram.
4. Com um clique, o sistema gera um kit de candidatura (currículo adaptado, carta e respostas) fiel ao currículo-base.
5. A pessoa se candidata manualmente pelo link e registra o andamento.

Candidatura automática, scraping de LinkedIn/Indeed e multi-tenant SaaS ficam fora.

## Estado de partida (resumo)

Já operacional:

- autenticação e RLS;
- perfis múltiplos;
- empresas;
- coleta Greenhouse manual e agendada, com deduplicação, normalização e ciclo de vida;
- matching determinístico;
- caixa diária;
- decisões;
- análise Gemini manual;
- dossiê Tavily+Gemini;
- Telegram;
- insights e diagnósticos.

Lacunas para o fluxo completo:

- só existe a fonte Greenhouse;
- não há currículo nem experiência no perfil;
- não há geração de currículo, carta ou respostas;
- o acompanhamento de candidaturas se limita ao status `applied`, sem etapas, datas ou notas na UI.

## E0 · Estabilizar a base (P0)

- **Objetivo:** partir de uma base verde e segura.
- **Itens:**
  - Concluir o WIP de recuperação de senha: corrigir o teste com fake timers e formatar com Prettier.
  - Atualizar `next` (e `eslint-config-next`) para ≥16.4.5, a menor versão sem advisories; o audit sugere 16.5.1 (exige autorização).
  - Confirmar as migrations remotas.
  - Reativar o workflow agendado, desativado por inatividade.
  - Commitar o WIP (exige autorização).
- **Agentes:** frontend, devops, QA.
- **Aceite:** suíte do DoD 100% verde; `npm audit` sem nenhuma vulnerabilidade crítica; recuperação de senha testada manualmente uma vez.
- **Bloqueios:** autorização para upgrade e commit; conferência das migrations no painel do Supabase.
- **Complexidade:** baixa.
- **Andamento em 2026-12-07:**
  - Teste corrigido; WIP formatado.
  - Fluxo de reset corrigido: StrictMode e suporte a `token_hash`.
  - Suíte do DoD verde (340 testes).
  - Feito na segunda rodada: `next` 16.5.1 e workflow reativado.
  - Feito: `cross-spawn` 7.0.6 → 7.1.2 (`npm update cross-spawn`, só lockfile, autorizado). `npm audit` sem críticos (19: 10 moderados e 9 altos).
  - Pendentes:
    - confirmar o primeiro run agendado novo;
    - conferir as migrations remotas (MCP);
    - deploy com `token_hash`;
    - configurar SMTP grátis e trocar o template;
    - teste de reset com e-mail real;
    - Demais alertas transitivos: `npm audit fix` (exige autorização).
    - Run agendado após a reativação: nenhum até 2026-12-07T22:40Z. O workflow está `active` desde 21:51Z, mas o horário das 22:17Z não gerou run (API pública). Reconferir; se continuar sem run, disparar `workflow_dispatch` (exige autorização).
    - Comparação das migrations remotas: pausada por decisão do usuário (Supabase MCP em pausa).

## E1 · Descoberta ampla de vagas (P0)

Prioridades definidas pela usuária em 2026-12-07. Cada frente é uma fatia própria e entra nesta ordem.

### E1.1 · Mais empresas no Greenhouse

> **Estado (2026-12-07):** implementado na branch `feat/e1-job-discovery`. O cadastro aceita a URL do board. Lista verificada em `docs/INTEGRATIONS.md`. Falta cadastrar as empresas escolhidas em produção.

- **Objetivo:** ampliar a cobertura com empresas-alvo, sem código novo de fonte.
- **Itens:**
  - A usuária define a lista de empresas-alvo, com apoio do PO.
  - Cadastro pela URL do board (`boards.greenhouse.io/<board>` ou `job-boards.greenhouse.io/<board>`), com prévia antes de salvar.
- **Aceite:** as empresas novas aparecem na coleta agendada e na caixa diária.
- **Bloqueios:** a lista de empresas.
- **Complexidade:** baixa.

### E1.2 · Captura manual de vagas do LinkedIn e do Indeed (prioritária)

> **Estado (2026-12-07):** implementado na branch `feat/e1-job-discovery` (`/jobs/manual`), sem a extração com Gemini, que fica para depois. Depende da migration `202612070001` aplicada no remoto.

- **Objetivo:** registrar uma vaga vista no LinkedIn ou no Indeed e passá-la pelo mesmo matching, pela caixa, pelas decisões e pelo acompanhamento.
- **Itens:**
  - A pessoa cola a URL e o texto da vaga. O RolePilot **não** busca a página automaticamente.
  - O `external_id` vem da URL canônica: `linkedin.com/jobs/view/<id>` ou o parâmetro `jk` do Indeed.
  - A deduplicação usa esse ID.
  - Extração opcional de cargo, empresa e local com Gemini, sempre revisada antes de salvar.
- **Modelo (migration):**
  - Hoje `jobs.provider` só aceita `greenhouse`, e `target_company_id` é obrigatório.
  - A migration permite os providers manuais (por exemplo `manual` + `source_platform`).
  - A empresa fica com vínculo opcional.
  - As vagas manuais ficam fora do fechamento por ausência na coleta.
- **Aceite:**
  - Colar a mesma URL duas vezes não duplica a vaga.
  - A vaga aparece em `/inbox` e em `/opportunities/[jobId]` e aceita decisões.
  - Nenhuma requisição é feita ao LinkedIn ou ao Indeed.
- **Complexidade:** média.

### E1.3 · Fonte InHire

> **Estado (2026-12-07):** adaptador implementado na branch `feat/e1-job-discovery` e ligado à prévia e às coletas manual e agendada. Contrato confirmado com tenants reais (ver `docs/INTEGRATIONS.md`). Falta cadastrar empresas em produção e observar uma coleta agendada real.

- **Objetivo:** primeira fonte nova com coleta automática.
- **Autorização confirmada em 2026-12-07:**
  - A documentação oficial (`docs.inhire.com.br/guides/guias/pagina-de-divulgacao/listar`) descreve um “endpoint público (sem autenticação)” que retorna as vagas publicadas do tenant: `GET https://api.inhire.app/job-posts/public/pages`, com o header obrigatório `X-Tenant: <tenant>` (tirado de `<tenant>.inhire.app`).
  - Uma leitura real com o tenant `loft` retornou HTTP 200, `{ tenantName, jobsPage: [] }`, ainda sem vagas.
  - Os campos de cada vaga não foram vistos em resposta real. Confirmar com um tenant que tenha vagas antes de escrever o mapper.
- **Itens:**
  - Adaptador `inhire` no contrato do Greenhouse.
  - Cadastro de empresa por `https://<tenant>.inhire.app`.
  - Timeout e erro controlado.
  - Referência MIT: `../career-ops/providers/inhire.mjs`.
- **Aceite:** um tenant real é coletado manual e agendadamente, deduplicado e normalizado; a falha da InHire não afeta o Greenhouse.
- **Complexidade:** média.

### E1.4 · Lever e Ashby, conforme as empresas acompanhadas

- **Itens:** um adaptador só quando uma empresa-alvo usar o ATS. Os endpoints públicos já foram identificados: `api.lever.co/v0/postings/<slug>` e `api.ashbyhq.com/posting-api/job-board/<slug>`.

### Complemento: Gupy

- Opcional (`portal.gupy.io/api/job-search/jobs`) e não bloqueia a E1.
- Confirmar autorização e termos antes de implementar.

### Coleta automática de LinkedIn e Indeed: não proposta

- **LinkedIn:** o User Agreement (seção 8.2, em vigor desde 2025-11-03) proíbe usar “software, devices, scripts, robots or any other means or processes (such as crawlers...) to scrape or copy the Services” e “bots or other unauthorized automated methods”. Não foi confirmada nenhuma API de vagas acessível a este projeto.
- **Indeed:** não foi possível confirmar uma API pública vigente nem os termos (`docs.indeed.com` retornou 403). Tratar como não autorizada até haver confirmação.
- Rever só se surgir uma integração autorizada e acessível.

### Para todas as frentes

- **Agentes:** PO, backend, frontend, QA.
- **Testes:**
  - mappers com fixtures;
  - parsing de URL do LinkedIn e do Indeed;
  - orquestração;
  - uma coleta real de leitura por fonte nova.

## E2 · Currículo-base no perfil (P0)

- **Objetivo:** guardar os fatos profissionais verificáveis de cada perfil.
- **Itens:**
  - Currículo-base (texto/Markdown) colado ou importado a partir do texto de um PDF.
  - Seções estruturadas: experiências, formação, certificações, idiomas, links.
  - Extração opcional via Gemini, sempre revisada pela pessoa antes de salvar.
- **Dependências:** E0. Nova migration (RLS por perfil).
- **Agentes:** PO, backend, frontend, UX, QA.
- **Aceite:**
  - O perfil salva e edita o currículo-base.
  - Outro usuário não consegue ler o currículo (teste de RLS e de autorização).
  - A extração por IA nunca é salva sem confirmação.
- **Bloqueios:** a leitura de PDF exige uma nova dependência (ver custo e licença) ou, alternativamente, apenas colar o texto na primeira versão.
- **Complexidade:** média.

## E3 · Kit de candidatura (P1)

- **Estado:** entregue na `develop` (PR #42). Fidelidade por trechos literais e IDs validados (ADR-008); PDF via `@react-pdf/renderer` da E2.

- **Objetivo:** a partir de uma vaga, gerar currículo adaptado, carta e respostas de formulário.
- **Itens:**
  - Ação explícita na página `/opportunities/[jobId]`.
  - Gemini estruturado com base apenas no currículo-base e na vaga.
  - Validação determinística: toda empresa, cargo, certificação ou número citado precisa existir no currículo-base.
  - Histórico persistido.
  - Exportação por cópia ou impressão em PDF via CSS (sem nova dependência).
- **Dependências:** E2.
- **Agentes:** PO, backend, frontend, QA.
- **Aceite:**
  - Nenhum fato fora do currículo-base passa pela validação (teste com tentativa de invenção).
  - A geração é sempre manual.
  - Uma falha do Gemini não apaga a versão anterior.
- **Bloqueios:** quota do free tier.
- **Complexidade:** média/alta.

## E4 · Acompanhamento de candidaturas (P1)

- **Estado:** entregue na `develop` (PR #43). Triagem e candidatura separadas, histórico só de acréscimo e correção por desfazer (ADR-009). A política `job_user_statuses_owned` passou a exigir vaga visível ao perfil.

- **Objetivo:** registrar e acompanhar cada candidatura.
- **Itens:**
  - Etapas após `applied`: entrevista, oferta, recusada, desistência.
  - Data de cada transição.
  - Notas na UI (a coluna já existe).
  - Lista `/applications` por perfil, com histórico.
- **Dependências:** E0. Pode rodar em paralelo a E1–E3.
- **Agentes:** backend, frontend, QA.
- **Aceite:** as transições ficam persistidas com timestamp; as notas são editáveis; a lista é filtrável e isolada por perfil.
- **Complexidade:** baixa/média.

## E5 · Notificações por pessoa (P1)

- **Estado:** implementada na branch `feat/e5-telegram-per-user` (PR para revisão). Vínculo em Configurações por deep link de uso único e webhook com segredo; roteamento pelo dono do perfil sem chat global (ADR-010). Digest diário continua fora.

- **Objetivo:** cada usuário recebe apenas as vagas dos próprios perfis.
- **Itens:**
  - `telegram_chat_id` por usuário, em vez da variável global.
  - Vínculo pelo comando `/start`.
  - Digest diário opcional.
- **Aceite:** as vagas de Flávia não chegam ao chat de Maria.
- **Bloqueios:** cada pessoa precisa iniciar o bot no Telegram (ação manual única).
- **Complexidade:** baixa/média.

## P2, depois do fluxo completo

- Métricas de funil.
- Calibração ou aprendizado do matching.
- Notificação por e-mail.
- Workday, SmartRecruiters e Workable.
- Ranking de fontes do dossiê.

## Fora de escopo

- Candidatura automática.
- Scraping de LinkedIn ou Indeed.
- Cadastro público e multi-tenant.
- Qualquer fallback pago.

## Próxima entrega recomendada

Revisar e fazer o merge da PR da E1 e aplicar a migration `202612070001` antes do deploy. Depois, cadastrar as empresas-alvo (Greenhouse e InHire) e observar uma coleta agendada. Em seguida, a E2 (currículo-base no perfil) e uma rodada de dependências para os alertas do `npm audit`.
