# Public deployment for scheduled collection

Supabase Auth is the interactive-user authentication boundary. Unauthenticated interactive
requests redirect to `/login`; ownership, persisted roles, and RLS authorize access after login.
The scheduler and notification worker have separate bearer secrets; neither grants interactive
user access, and an interactive user session does not grant system-route access.

## Before deployment

1. Connect this repository to a personal Vercel Hobby project. Do not enable paid services,
   Vercel Cron, or a production deployment-protection bypass.
2. Configure these variable names for the Vercel Production environment. Set values only in
   the Vercel dashboard; never commit or share them:
   - `NEXT_PUBLIC_APP_URL`
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `GEMINI_API_KEY`
   - `GEMINI_MODEL`
   - `TAVILY_API_KEY` (server-only; used exclusively by explicit opportunity research)
   - `SCHEDULER_SECRET`
   - `NOTIFICATION_WORKER_SECRET`
   - `TELEGRAM_BOT_TOKEN`
   - `TELEGRAM_BOT_USERNAME` (sem `@`; E5)
   - `TELEGRAM_WEBHOOK_SECRET` (E5)
   - `TELEGRAM_CHAT_ID` apenas até a conclusão do E5 (ver seção abaixo); depois é removida
3. Deploy manually through Vercel and obtain the production HTTPS URL.

## Verify the deployment boundary

1. Open `/`, `/profiles`, `/companies`, `/jobs`, `/jobs/evaluate`, and `/insights` in a
   private browser window. Each must redirect to `/login` without a Supabase session.
2. Sign in with a mapped account and confirm its allowed routes load; verify a normal user
   cannot access another profile and an admin can access the authorized admin scope.
3. Send a `POST` to `/api/collection/scheduled` without an `Authorization: Bearer ...`
   header. It must return `401`.
4. Send a `POST` to `/api/notifications/deliver` without its bearer header. It must return `401`.
5. Do not send either correct system secret for these initial public-access checks.

## Connect GitHub Actions only after the boundary passes

1. In GitHub repository secrets, configure `ROLEPILOT_SCHEDULER_URL`, `SCHEDULER_SECRET`,
   `NOTIFICATION_WORKER_URL`, and `NOTIFICATION_WORKER_SECRET`. Both URLs are the
   production HTTPS base URL, without their API suffixes.
2. Confirm the workflow uses `POST`, the dedicated bearer secrets, and the approximately-hourly
   `17 * * * *` schedule. Delivery is a second job that waits for successful collection; its
   failure is independently visible and does not change collection history.
3. Manually run the existing `workflow_dispatch` only after the above access checks pass.
4. Verify the resulting `collection_runs` row has `trigger = scheduled`, then review the
   GitHub Actions run before relying on later cron invocations.

## Limits and follow-up

## Notifications V1 smoke test

1. Sign in as an admin and open `/insights/notifications`. A normal user must reach `/insights` and an anonymous visitor `/login` before outbox data loads.
2. Confirm Telegram reports configured without showing the token or chat ID. Send the fixed test message once, verify it arrives, and verify an immediate second click is rate-limited.
3. Do not create a job, collection, matching result, decision, or normal outbox event for this test.
4. The first real notification is recognized by a normal scheduled collection creating a new eligible job, its profile-scoped `new_eligible_job` event, a matching Telegram message, and that same event becoming `delivered` with `delivered_at` recorded.
5. For a delivery failure, inspect only its safe classification and attempt count. Attempts one and two stay pending after the 60-second lease; attempt three becomes failed.

`maxDuration = 180` is explicitly configured on the scheduler route. Vercel's current Fluid
Compute documentation permits up to 300 seconds on Hobby, so this remains bounded while leaving
meaningful headroom above observed 50-55 second collections. The workflow's `curl` has a separate
10-second connection timeout and 210-second total timeout; the collection job itself has a
5-minute ceiling. Confirm Fluid Compute remains enabled for the production project before relying
on the 180-second setting.

The scheduler recovers a `collection_runs` row only after it has remained `running` for more than
5 minutes, which is greater than the maximum legitimate 180-second execution. Recovery atomically
marks that historical row `failed` and sets `finished_at`, without changing its counters or company
results, then acquires a replacement row subject to the existing unique-running index. A recent
overlap returns 409 and is a controlled workflow skip; authorization failures, other client errors,
server errors, and transport failures remain workflow failures. This requires migration
`202608110002_acquire_collection_run_with_stale_recovery.sql`; do not apply it remotely without
the normal authorized migration procedure.

The previously abandoned production run `00084f32-81b0-4e9f-8e20-7855d04c87df` may be manually
finalized only after confirming it is still stale. Do not run an automated production repair from
this repository.

The service-role key must remain server-only in every environment. Public signup, OAuth, and
broader multi-tenant product rollout remain out of scope.

## Auth deployment boundary

Supabase Auth, ownership, and RLS have passed the production smoke test. Do not add a second
interactive access secret. Keep scheduler and notification bearer secrets unchanged. The
ownership model and the explicit future `user_id not null` decision are documented in
`docs/architecture/AUTHENTICATION_STRATEGY.md`.

## E5 — Telegram por usuário

O chat global (`TELEGRAM_CHAT_ID`) deixa de existir. Cada usuário vincula o próprio chat do Telegram
em Configurações; o Telegram entrega as mensagens do bot em `POST /api/telegram/webhook`
(pública, runtime nodejs), que valida o header `X-Telegram-Bot-Api-Secret-Token` contra
`TELEGRAM_WEBHOOK_SECRET`. O worker (GitHub Actions para `/api/notifications/deliver`) não muda,
mas passa a resolver o chat pelo dono do perfil. Webhook e `getUpdates` são mutuamente exclusivos
no Telegram: não use `getUpdates` depois de registrar o webhook.

### Ordem de implantação (primeiro lançamento: só a conta da Maria)

Nada abaixo é executado pelo repositório; cada passo remoto exige ação e autorização manual.
Em 08/12/2026 o histórico remoto terminava em `202608180001` e produção servia `main` @ `3709f0e`
(pré-E1): a primeira implantação leva E1–E5 juntas. Produção é a branch `main` (deploy automático
da Vercel a cada push); promover = fast-forward de `main` até o SHA validado de `develop`.
Este primeiro lançamento tem **uma única usuária (Maria, admin)**; contas adicionais ficam para
depois e seguem o mesmo passo de vínculo.

**Compatibilidade.** O código antigo usa só a service role e roda sem erro sobre o schema de cada
migration (E1 mantém `provider='greenhouse'` válido; E4 só barra vaga manual de outro perfil, que
não existe antes do código novo). O código novo **quebra** sem as migrations (`owner_profile_id`,
`telegram_links` e RPCs inexistentes): aplique as migrations antes de promover `main`.

**Evidências: não misture.** Registre cada uma separadamente:

- _CI_: checks `quality` e `database-and-e2e` do SHA a promover (Telegram e Gemini simulados).
- _Mensagem real_: a mensagem de teste do admin chegou ao Telegram da Maria.
- _Coleta agendada_: uma execução com `event = schedule` concluída com sucesso **e** a linha em
  `collection_runs` com `trigger = scheduled`. "Workflow ativo" não prova que o agendamento roda.

1. **Confirmar o SHA verde.** O SHA de `develop` a promover tem os dois checks do CI em
   `success`, e `main` é ancestral dele (fast-forward possível).
2. **Envs na Vercel (Production).** O código antigo as ignora, então podem entrar antes. Incluir
   `TELEGRAM_BOT_USERNAME` (sem `@`) e `TELEGRAM_WEBHOOK_SECRET`. Gere o segredo localmente, com
   1 a 256 caracteres em `[A-Za-z0-9_-]`:
   `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.
   Cole-o só no campo da Vercel. Confira a presença (não os valores) das demais da lista acima.
   As `NEXT_PUBLIC_*` entram no build e precisam existir antes do deploy. Não defina
   `TELEGRAM_API_BASE_URL` (só testes locais) e mantenha `TELEGRAM_CHAT_ID` por enquanto.
3. **Pausar o workflow agendado.** GitHub, Actions, "Scheduled job collection", Disable workflow.
   Faça isso fora do minuto :17 e sem execução em andamento. Ele fica pausado até o passo 9, pelo
   motivo abaixo.
   - Evento criado enquanto a Maria ainda não vinculou vira `skipped/recipient_not_linked`.
   - Evento criado antes do vínculo vira `skipped/created_before_link`.
   - Nenhum dos dois é reenviado.
4. **Conferir o histórico remoto e aplicar as migrations.** Com o projeto vinculado, rode
   `npx supabase migration list`. Alternativa no SQL Editor:
   `select version from supabase_migrations.schema_migrations order by version;`.
   - **Conferir.** As pendentes devem ser exatamente `202612070001`, `202612080001`,
     `202612090001`, `202612100001` e `202612110001`, nessa ordem. Se houver lacuna, versão fora
     de ordem ou versão desconhecida, pare.
   - **Aplicar.** Rode `npx supabase db push`, somente com autorização explícita. Não use
     `apply_migration` do MCP: ele grava outra versão e o histórico deixa de bater com os arquivos.
     A `202612110001` converte os eventos `pending` existentes em `skipped/created_before_link`
     (0 em 08/12/2026).
   - **Conferir de novo.** `npx supabase migration list` deve mostrar as cinco aplicadas.
5. **Promover `main` por fast-forward** até o SHA do passo 1 (merge commit ou squash geram outro
   SHA). A Vercel publica automaticamente.
   - Confirme o deployment de Production com esse SHA.
   - `POST /api/telegram/webhook` sem o header deve responder **401**. Um 503 significa segredo
     ausente.
6. **Registrar o webhook uma vez.** Use variáveis sem histórico; o token aparece na URL da API.
   ```bash
   set +o history
   read -rs BOT_TOKEN; read -rs WEBHOOK_SECRET
   APP_URL="https://<dominio-de-producao>"
   curl --silent "https://api.telegram.org/bot${BOT_TOKEN}/getWebhookInfo"   # antes: pending_update_count
   curl --silent --show-error --request POST "https://api.telegram.org/bot${BOT_TOKEN}/setWebhook" \
     --data-urlencode "url=${APP_URL}/api/telegram/webhook" \
     --data-urlencode "secret_token=${WEBHOOK_SECRET}" \
     --data-urlencode 'allowed_updates=["message"]' \
     --data-urlencode "drop_pending_updates=true"
   curl --silent "https://api.telegram.org/bot${BOT_TOKEN}/getWebhookInfo"
   unset BOT_TOKEN WEBHOOK_SECRET; set -o history
   ```
   - **Destino.** A URL é HTTPS na porta 443, suportada pelo Telegram (443, 80, 88 ou 8443).
   - **O que é descartado.** `drop_pending_updates=true` descarta só mensagens enviadas ao bot nas
     últimas 24 h e ainda não lidas. Nenhuma contém código de vínculo válido, porque os códigos só
     existem a partir do código novo.
   - **Esperado.** `url` igual ao endpoint, `pending_update_count` 0 e nenhum
     `last_error_message`.
   - Webhook e `getUpdates` são exclusivos: não use `getUpdates` depois disto.
7. **Maria vincula o próprio Telegram.** O passo único:
   - Em Configurações, "Vincular Telegram", depois "Abrir Telegram" e, no Telegram, "Iniciar".
   - O bot responde "Pronto!…".
   - Ao tocar em "Já iniciei, atualizar", Configurações mostra "Vinculado desde {data}". O chat id
     nunca aparece.
8. **Mensagem de teste autorizada.** Em `/insights/notifications`, envie uma vez a mensagem de
   teste do admin. Ela vai para o chat da própria Maria. Registre-a como evidência _mensagem real_.
9. **Reativar o workflow agendado.** Opcionalmente, dispare um `workflow_dispatch` (evidência
   manual, não agendada). Depois, espere uma execução com `event = schedule` e confira:
   - `collection_runs` com `trigger = scheduled`;
   - o job `deliver-notifications` em `success`;
   - uma vaga nova elegível chega ao chat da Maria; vagas anteriores ao vínculo não chegam.
10. **Remover `TELEGRAM_CHAT_ID` da Vercel só depois de alguns dias estáveis.** O código novo não
    a lê; mantê-la preserva o rollback para o código antigo.

### Rollback

- Desfazer o webhook: `curl --silent "https://api.telegram.org/bot${BOT_TOKEN}/deleteWebhook"`
  (acrescente `?drop_pending_updates=true` se não quiser reprocessar mensagens). O bot deixa de
  chamar o app; vínculos já feitos permanecem no banco, mas novos vínculos não são concluídos.
- O código anterior ao E1 (`3709f0e`) lança erro para qualquer vaga com `provider` diferente de
  `greenhouse`. Depois da primeira vaga manual ou InHire/Lever, voltar a ele quebra `/jobs`, a coleta
  e o worker: o caminho passa a ser correção para a frente.
- Reverter o deploy para o commit anterior ao E5 reativa código que depende de `TELEGRAM_CHAT_ID`.
  Se a variável já tiver sido removida, o Telegram fica "missing" e nenhuma notificação é enviada
  (eventos ficam pendentes e, após 3 tentativas, falham). Recrie a variável com o chat global antes
  de reverter. As tabelas e funções novas são aditivas e podem ficar; a conversão de eventos
  `pending` para `skipped/created_before_link` não é revertida automaticamente e esses eventos não
  serão reenviados.
- Não há migration down. Reversão de schema só com SQL revisado e autorização explícita.

### Riscos

- **Migration antes do código novo:** entre a migration (passo 4) e o deploy (passo 5), o worker
  antigo ainda usa o chat global e a conversão já marcou eventos antigos como `skipped`. Faça
  os passos 4 e 5 em sequência, com o workflow agendado pausado (passo 3), e reative-o só no passo 9.
- **Webhook antes do segredo na Vercel:** registrar o webhook sem `TELEGRAM_WEBHOOK_SECRET`
  configurado e implantado faz todas as chamadas serem rejeitadas; siga a ordem acima.
- **Segredo divergente:** o `secret_token` do `setWebhook` deve ser idêntico à env; para rotacionar,
  altere a env, faça deploy e rode `setWebhook` novamente.
- **Exposição do token:** o token aparece na URL da API do Telegram; use variáveis sem histórico e
  nunca o cole em issues, logs ou documentos.
