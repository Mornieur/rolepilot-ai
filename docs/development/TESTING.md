# Testes

Quatro camadas, todas sem credenciais nem dados de produção.

| Camada                               | Comando                   | Requisito                          | O que prova                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------ | ------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Unitário e componentes (Vitest)      | `npm test`                | nenhum                             | regras, mappers, actions e componentes com dependências simuladas; HTTP das fontes via MSW                                                                                                                                                                                                                                                                                                                                                 |
| Migrations e RLS (pgTAP)             | `npm run test:db`         | stack local do Supabase            | checks, índices, RLS por conta e por perfil, admin, anon, cascata (inclui `candidate_resumes` e `application_kits`)                                                                                                                                                                                                                                                                                                                        |
| Upgrade com dados antigos (pgTAP)    | `npm run test:db:upgrade` | stack local do Supabase            | dois cenários: dados até `202608180001` sobrevivem à `202612070001` (`pre-e1/`); decisões `applied`, `rejected` e `saved` com notas, criadas até `202612090001`, passam pela `202612100001` (`pre-e4/`): só `applied` vira candidatura, com data desconhecida, e as notas ficam intactas; eventos `pending`, `delivered`, `failed` e `skipped` passam pela `202612110001` (`pre-e5/`): só os pendentes viram `skipped/created_before_link` |
| Ponta a ponta (Playwright, Chromium) | `npm run test:e2e`        | stack local do Supabase + Chromium | `/jobs/manual`, `/profiles/resume` e o kit em `/opportunities/[id]`, com varredura axe                                                                                                                                                                                                                                                                                                                                                     |

## HTTP simulado (MSW)

- `src/test/msw/server.ts`: `installMockNetwork()` liga o servidor MSW na suíte. Qualquer requisição sem handler vira erro de rede **e** falha o teste no `afterEach`, com a URL. Assim um teste nunca toca a rede real nem confunde falta de mock com "fonte indisponível".
- `src/test/msw/job-sources.ts`: URLs, fábricas de vagas e handlers compartilhados por Greenhouse e InHire.
- Casos cobertos: sucesso, lista vazia válida (coleta completa), HTTP 4xx/5xx, JSON malformado, formato inesperado, falha de rede e timeout. Uma resposta incompleta nunca é tratada como ausência confirmada.
- Testes que usam MSW declaram `// @vitest-environment node`.

## Stack local do Supabase

1. Docker Desktop (ou Docker Engine) ligado.
2. `npm run db:start`: sobe apenas banco, Auth, PostgREST e Kong (`supabase start -x …`), aplica todas as migrations e o `supabase/seed.sql`. A primeira vez baixa as imagens.
3. `npm run db:stop` ao terminar. `npx supabase db reset` recria o banco do zero.

Os comandos da CLI são locais por padrão. Nunca acrescente `--remote`: ele apontaria para o projeto de produção.

## Playwright

- Primeira vez: `npx playwright install chromium` (no Linux/CI: `--with-deps`).
- `npm run test:e2e` sobe o próprio `next dev` em `127.0.0.1:3100` e nunca reaproveita um servidor existente.
- A configuração lê URL e chaves da stack local (`npx supabase status -o json`) e recusa qualquer host que não seja local. As variáveis de Gemini, Tavily, Telegram e do agendador são definidas vazias, o que tem precedência sobre o `.env.local`.
- Cada teste cria contas descartáveis (`e2e-…@rolepilot.test`) com um perfil e as apaga no fim.
- `e2e/resume.spec.ts` cobre:
  - colar, confirmar, salvar, recarregar e editar;
  - validação no cliente (sem confirmação nada é salvo);
  - importação de `e2e/fixtures/resume-text.pdf` (texto em português, 2 páginas) para a prévia editável;
  - mensagens para PDF escaneado, arquivo que não é PDF e arquivo acima de 5 MB;
  - download do PDF, relido com `unpdf` para conferir acentos;
  - carga sob demanda: nenhum código do pdf.js ou do pdfkit é baixado antes do uso;
  - isolamento: outra conta com `?profileId=` alheio vê "Perfil indisponível" e salva só no próprio perfil.
- `e2e/application-kit.spec.ts` cobre:
  - perfil sem currículo-base: atalho para o editor e nenhuma chamada ao Gemini;
  - geração com perguntas coladas, verificando que cada linha do currículo adaptado existe no currículo-base;
  - "Precisa da sua resposta" em pergunta salarial, PDF do currículo adaptado e recarga;
  - duplo clique gerando uma única chamada;
  - falha do provedor e tentativa de invenção mantendo o kit anterior;
  - selo de currículo alterado;
  - outra conta sem acesso à vaga manual nem ao kit.
- `e2e/applications.spec.ts` cobre:
  - decisão "Candidatada" na oportunidade, link "Ver em Candidaturas" e a vaga em Candidatada;
  - mudança para Entrevista, nota salva, recarga com etapa, histórico e nota persistidos;
  - "Desfazer última mudança" voltando para Candidatada com evento de correção;
  - filtro por etapa sem resultado e "Limpar filtro";
  - axe na lista de candidaturas;
  - outra conta: lista vazia e "Perfil indisponível." com o `?profileId=` alheio.
- `e2e/telegram-link.spec.ts` cobre, em Configurações:
  - "Não vinculado", axe, geração do link e `/start` pelo webhook com o segredo;
  - "Já iniciei, atualizar" levando a "Vinculado desde";
  - reuso do código, segredo errado (401), `/start` em grupo e o mesmo chat numa segunda conta;
  - desvincular com confirmação.
- `e2e/sidebar.spec.ts` cobre o menu lateral no desktop:
  - "Recolher menu" libera a largura do conteúdo e deixa "Expandir menu" visível e com foco, com axe;
  - a escolha persiste ao recarregar e navegar;
  - com o menu recolhido, a janela estreita mantém a gaveta do celular, o Esc e o retorno do foco;
  - ao alargar de novo, o estado recolhido volta e "Expandir menu" restaura o menu.
- `e2e/telegram-routing.spec.ts` roda o worker real contra o banco local e um Telegram falso:
  - duas contas e três perfis, com cada evento no chat do dono;
  - nada para o admin nem para outra conta;
  - sem vínculo vira `recipient_not_linked`; evento anterior ao vínculo vira `created_before_link`;
  - chat bloqueado (403) continua `pending` com `unauthorized`;
  - depois de desvincular, nada é enviado.
- **Telegram falso no E2E:** o Playwright sobe `e2e/support/fake-telegram.mjs` em `127.0.0.1:3198`; o `next dev` recebe `TELEGRAM_API_BASE_URL`, aceito só para loopback e fora de produção. Os valores de teste ficam em `e2e/support/e2e-env.ts` e nenhum é segredo real.
- **Gemini falso no E2E:** o Playwright sobe `e2e/support/fake-gemini.mjs` em `127.0.0.1:3199` e o `next dev` recebe `GEMINI_BASE_URL` apontando para ele.
  - O app só aceita esse override para host loopback e fora de produção.
  - O fake responde com IDs tirados do próprio pedido.
  - Um título de vaga com `[falha]` faz o fake devolver 503; com `[invenção]`, ele devolve um ID inexistente e texto livre.
  - `GET /calls` conta as chamadas.
  - A API real nunca é chamada.
- As fixtures de PDF são geradas por `node scripts/fixtures/generate-resume-pdfs.mjs`.
- Efeito colateral conhecido: o `next dev` do Next 16.5.1 reescreve blocos gerenciados do `AGENTS.md`. Não commite essa alteração junto com outro trabalho; descarte-a ou decida à parte (`agentRules` e `experimental.agentUpgrade` no `next.config`).

## Acessibilidade (axe)

`expectNoAxeViolations(page, known?, scope?)` em `e2e/support/axe.ts` falha com qualquer violação WCAG 2.1 A/AA que não esteja na lista `known` do próprio teste. Não há mais exceções globais.

- **Tema do FeitozaUI.** O FeitozaUI 0.3 emite sempre os valores de `colorRoles.dark`. `src/lib/feitoza-theme.ts` tem um plugin do styled-components, registrado em `styled-components-registry.tsx`, que troca cada um desses valores por uma variável `--fz-…`. `globals.css` define essas variáveis com `colorRoles.light` no tema claro e `colorRoles.dark` no escuro. O texto "muted" (ajuda dos campos e placeholders) foi ajustado para AA nos dois temas. `feitoza-theme.test.ts` falha se o bloco do CSS divergir dos tokens.
- **Tema sem flash.** A escolha fica no cookie `rolepilot-theme`, e o layout renderiza `<html data-theme>` no servidor. Sem cookie, o atributo fica ausente e o CSS segue `prefers-color-scheme`. As classes `dark:` do Tailwind seguem o mesmo critério (`@custom-variant dark`).
- **Cobertura.** `e2e/theme.spec.ts` confere:
  - a primeira pintura com JavaScript desligado (sistema claro ou escuro, e cookie);
  - recarga, navegação e troca de tema, sem erro de hidratação;
  - axe nas telas principais nos dois temas.

## Tipos do banco

`npm run db:types` gera `src/features/profiles/types/database.generated.ts` a partir da stack local. O CI roda o comando e falha se o arquivo mudar; depois de uma migration, rode-o e commite o resultado.

## CI

`.github/workflows/ci.yml` roda em todo push, o que inclui o head de cada PR, e não usa secrets:

- `quality`: format, typecheck, lint, Vitest e build com configuração pública fictícia.
- `database-and-e2e`: sobe a stack local do Supabase no runner, confere os tipos gerados e roda pgTAP, o teste de upgrade e o Playwright. Em falha, publica o relatório como artefato.

`npm run test:db:upgrade` recria o banco local; não rode com dados locais que queira manter.

## Lacuna resolvida

A política `job_user_statuses_owned` agora exige também que a vaga seja visível ao perfil (E4, `202612100001`), e um gatilho aplica a mesma regra a qualquer escrita, inclusive pela service role. O antigo `todo` do pgTAP virou verificação ativa.
