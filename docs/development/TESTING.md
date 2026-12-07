# Testes

Quatro camadas, todas sem credenciais nem dados de produção.

| Camada                               | Comando                   | Requisito                          | O que prova                                                                                           |
| ------------------------------------ | ------------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Unitário e componentes (Vitest)      | `npm test`                | nenhum                             | regras, mappers, actions e componentes com dependências simuladas                                     |
| Migrations e RLS (pgTAP)             | `npm run test:db`         | stack local do Supabase            | checks, índices, RLS por conta e por perfil, admin, anon, cascata                                     |
| Upgrade com dados antigos (pgTAP)    | `npm run test:db:upgrade` | stack local do Supabase            | uma vaga Greenhouse e uma decisão criadas com o schema até `202608180001` sobrevivem à `202612070001` |
| Ponta a ponta (Playwright, Chromium) | `npm run test:e2e`        | stack local do Supabase + Chromium | `/jobs/manual` no navegador: cadastro, recarga, reenvio sem duplicar, decisão e bloqueio entre contas |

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
- Efeito colateral conhecido: o `next dev` do Next 16.5.1 reescreve blocos gerenciados do `AGENTS.md`. Não commite essa alteração junto com outro trabalho; descarte-a ou decida à parte (`agentRules` e `experimental.agentUpgrade` no `next.config`).

## CI

`.github/workflows/ci.yml` roda em todo push, o que inclui o head de cada PR, e não usa secrets:

- `quality`: format, typecheck, lint, Vitest e build com configuração pública fictícia.
- `database-and-e2e`: sobe a stack local do Supabase no runner e roda pgTAP, o teste de upgrade e o Playwright. Em falha, publica o relatório como artefato.

`npm run test:db:upgrade` recria o banco local; não rode com dados locais que queira manter.

## Lacuna conhecida

A política `job_user_statuses_owned` confere o perfil, mas não a visibilidade da vaga. O pgTAP registra isso como `todo`. O app bloqueia o caso em `saveJobStatusAction`, e o banco ainda não. A correção proposta, que também restringe o `with check` à vaga visível ao perfil, fica para uma migration própria.
