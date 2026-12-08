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

### Ordem de implantação

Nada abaixo é executado pelo repositório; cada passo remoto exige ação e autorização manual.
O estado remoto das migrations não foi verificado (ver `docs/CURRENT_STATE.md`).

1. **Pausar o workflow agendado** (GitHub, Actions, "Scheduled job collection", Disable workflow).
   Isso evita que o worker antigo ainda use o chat global entre a migration e o deploy.
2. **Conferir o histórico remoto de migrations.** Com o projeto vinculado
   (`npx supabase link --project-ref <ref>`), rode `npx supabase migration list`. Alternativa no
   SQL Editor do Supabase:
   `select version from supabase_migrations.schema_migrations order by version;`
   Identifique quais das versões abaixo ainda faltam; a lista deve terminar, antes do E5, na última
   migration já aplicada, e as pendentes devem ser exatamente um sufixo contíguo desta ordem:
   `202612070001`, `202612080001`, `202612090001`, `202612100001`, `202612110001`.
   Se houver lacuna, versão fora de ordem ou versão desconhecida, pare e investigue.
3. **Aplicar as migrations pendentes em ordem** (`npx supabase db push` com o projeto vinculado,
   somente com autorização explícita). A `202612110001_telegram_per_user.sql` cria vínculo, códigos
   e updates processados, e converte os eventos `pending` existentes em
   `skipped/created_before_link`. Rode `npx supabase migration list` de novo: as cinco versões
   devem constar como aplicadas local e remotamente.
4. **Configurar as envs na Vercel (Production)**, sem remover `TELEGRAM_CHAT_ID` ainda:
   `TELEGRAM_BOT_TOKEN` (já existe), `TELEGRAM_BOT_USERNAME` (sem `@`) e `TELEGRAM_WEBHOOK_SECRET`.
   `TELEGRAM_API_BASE_URL` serve só para testes locais (loopback) e é ignorada em produção: não a defina.
5. **Gerar o segredo localmente**, de 1 a 256 caracteres em `[A-Za-z0-9_-]` (base64url usa só esse
   alfabeto; 32 bytes geram 43 caracteres):
   `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`
   Cole o resultado apenas no campo da Vercel; não o salve em arquivo versionado nem em chat.
6. **Deploy manual na Vercel** e anotar a URL HTTPS de produção. Confirme que
   `POST /api/telegram/webhook` sem o header responde erro de autorização (não 2xx).
7. **Registrar o webhook UMA vez**, com variáveis de shell para o token e o segredo não ficarem no
   histórico. Em bash, desligue o histórico na sessão e leia sem eco:
   ```bash
   set +o history
   read -rs BOT_TOKEN; read -rs WEBHOOK_SECRET
   APP_URL="https://<dominio-de-producao>"
   curl --silent --show-error --request POST "https://api.telegram.org/bot${BOT_TOKEN}/setWebhook"      --data-urlencode "url=${APP_URL}/api/telegram/webhook"      --data-urlencode "secret_token=${WEBHOOK_SECRET}"      --data-urlencode 'allowed_updates=["message"]'      --data-urlencode "drop_pending_updates=true"
   ```
   (PowerShell: `$BOT_TOKEN = Read-Host -AsSecureString` e converta apenas em memória.) A URL deve
   ser HTTPS em porta suportada pelo Telegram: 443, 80, 88 ou 8443 (a Vercel usa 443).
   `drop_pending_updates=true` descarta mensagens acumuladas antes do registro.
8. **Conferir com `getWebhookInfo`**:
   `curl --silent "https://api.telegram.org/bot${BOT_TOKEN}/getWebhookInfo"`. Esperado: `url`
   igual ao endpoint, `pending_update_count` 0 e sem `last_error_message`. Depois,
   `unset BOT_TOKEN WEBHOOK_SECRET; set -o history`.
9. **Remover `TELEGRAM_CHAT_ID` da Vercel** (e redeploy se a Vercel exigir para aplicar a mudança).
10. **Reativar o workflow agendado** e, se quiser, disparar um `workflow_dispatch`.
11. **Smoke test:** cada pessoa faz o passo único de vínculo: em Configurações, toca em
    "Vincular Telegram", depois em "Abrir Telegram" e, no Telegram, em "Iniciar". O bot responde
    "Pronto!…" e, após "Já iniciei, atualizar", Configurações mostra "Vinculado desde {data}" (o
    chat id nunca é exibido). Uma vaga nova elegível daquele perfil chega só ao chat do dono do
    perfil; vagas anteriores ao vínculo não são enviadas.

### Rollback

- Desfazer o webhook: `curl --silent "https://api.telegram.org/bot${BOT_TOKEN}/deleteWebhook"`
  (acrescente `?drop_pending_updates=true` se não quiser reprocessar mensagens). O bot deixa de
  chamar o app; vínculos já feitos permanecem no banco, mas novos vínculos não são concluídos.
- Reverter o deploy para o commit anterior ao E5 reativa código que depende de `TELEGRAM_CHAT_ID`.
  Se a variável já tiver sido removida, o Telegram fica "missing" e nenhuma notificação é enviada
  (eventos ficam pendentes e, após 3 tentativas, falham). Recrie a variável com o chat global antes
  de reverter. As tabelas e funções novas são aditivas e podem ficar; a conversão de eventos
  `pending` para `skipped/created_before_link` não é revertida automaticamente e esses eventos não
  serão reenviados.
- Não há migration down. Reversão de schema só com SQL revisado e autorização explícita.

### Riscos

- **Migration antes do código novo:** entre a migration (passo 3) e o deploy (passo 6), o worker
  antigo ainda usa o chat global e a conversão já marcou eventos antigos como `skipped`. Faça
  passos 3 a 6 em sequência, com o workflow agendado pausado (passo 1), e reative-o só no passo 10.
- **Webhook antes do segredo na Vercel:** registrar o webhook sem `TELEGRAM_WEBHOOK_SECRET`
  configurado e implantado faz todas as chamadas serem rejeitadas; siga a ordem acima.
- **Segredo divergente:** o `secret_token` do `setWebhook` deve ser idêntico à env; para rotacionar,
  altere a env, faça deploy e rode `setWebhook` novamente.
- **Exposição do token:** o token aparece na URL da API do Telegram; use variáveis sem histórico e
  nunca o cole em issues, logs ou documentos.
