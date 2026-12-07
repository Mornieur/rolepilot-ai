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
  - Pendentes:
    - confirmar o primeiro run agendado novo;
    - conferir as migrations remotas (MCP);
    - deploy com `token_hash`;
    - configurar SMTP grátis e trocar o template;
    - teste de reset com e-mail real;
    - Correção pontual do `cross-spawn` (crítico, só em desenvolvimento, via `eslint@9.39.5`): `npm update cross-spawn` muda apenas o lockfile, de 7.0.6 para 7.1.2, dentro do range `^7.0.6` (dry-run em 2026-12-07). Exige autorização.
    - Demais alertas transitivos: `npm audit fix` (exige autorização).
    - Run agendado após a reativação: nenhum até 2026-12-07T22:40Z. O workflow está `active` desde 21:51Z, mas o horário das 22:17Z não gerou run (API pública). Reconferir; se continuar sem run, disparar `workflow_dispatch` (exige autorização).
    - Comparação das migrations remotas: pausada por decisão do usuário (Supabase MCP em pausa).

## E1 · Descoberta ampla de vagas (P0)

- **Objetivo:** a coleta agendada cobre Gupy, Lever e Ashby, além do Greenhouse.
- **Itens:**
  - Um adaptador por provider, no mesmo contrato do Greenhouse (`src/features/job-sources/*`).
  - Despacho por `source_type` em `run-collection`.
  - Cadastro de empresa por URL, com detecção do ATS.
  - Prévia antes de salvar.
- **Dependências:** E0. Usar `../career-ops/providers` (MIT) como referência.
- **Agentes:** PO (escolher as empresas-alvo), backend, frontend, QA.
- **Aceite:**
  - Uma empresa de cada provider é cadastrada pela URL, coletada manual e agendadamente, deduplicada e normalizada.
  - Cada adaptador tem timeout e erro controlado.
  - A falha de um provider não afeta os outros.
- **Testes:** unitários dos mappers com fixtures; teste de orquestração; uma coleta real de leitura por provider.
- **Bloqueios:** nenhum. As APIs são públicas e grátis.
- **Complexidade:** média. É a maior alavanca de valor.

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

E0, seguida de E1 com Gupy primeiro, por ser o ATS dominante no Brasil.
