# Referência para agentes

Onde consultar cada parte do sistema. As regras ficam em `AGENTS.md` e não são repetidas aqui.

- **Next.js 16.5.1:** guias locais em `node_modules/next/dist/docs/`: `app/` para o App Router e `app/guides/upgrading/` para notas de upgrade. A antiga função de middleware agora é `src/proxy.ts`. O Strict Mode é padrão no App Router, então os effects rodam duas vezes em dev.
- **Supabase Auth (`@supabase/supabase-js` 2.111.0):**
  - O cliente de browser fica em `src/features/auth/browser-supabase.ts` e usa PKCE com `detectSessionInUrl: false`.
  - Para conferir o comportamento real, leia `node_modules/@supabase/auth-js/dist/module/GoTrueClient.d.ts` e o JS em `dist/main/`.
  - Recuperação de senha: `token_hash` + `verifyOtp` funciona em qualquer dispositivo; `?code=` só funciona no navegador que pediu o link (guia oficial em supabase.com/docs/guides/auth/passwords).
- **Supabase MCP:** o `.mcp.json` declara o servidor oficial com `read_only=true&features=database`. Ele exige OAuth no navegador (`/mcp`). Use-o apenas para inspeção, como `list_migrations`. O `github` (Actions, somente leitura) exige a variável de ambiente `GITHUB_PAT`. Os dois servidores precisam ser aprovados pelo usuário.
- **FeitozaUI:** importe somente de `@/components/feitoza-ui`, que reexporta `@feitoza-ui/core`. O `Input` acrescenta um `*` ao rótulo dos campos obrigatórios; nos testes, use regex (`getByLabelText(/^Nova senha/)`).
- **Vitest + Testing Library:**
  - Com fake timers e `waitFor`, use `vi.useFakeTimers({ shouldAdvanceTime: true })`.
  - No Windows, rode a partir de `C:\` maiúsculo.
  - No PowerShell, use `npx.cmd` caso `npx.ps1` seja bloqueado pela política de execução.
- **Testes de banco e E2E:** comandos, requisitos e garantias em `docs/development/TESTING.md`. A stack local do Supabase usa Docker; nunca use `--remote` na CLI.
- **GitHub Actions (repositório público):** leitura sem login pela API REST, por exemplo `curl -s "https://api.github.com/repos/Mornieur/rolepilot-ai/actions/runs?per_page=5"` e `.../actions/workflows` para o estado. Logs e reativação exigem login (`gh` não está instalado).
- **Vercel:** o último deploy e o seu SHA estão na API de Deployments do GitHub (`.../deployments` e `.../deployments/<id>/statuses`). `vercel inspect` exige a CLI e login, que não estão disponíveis.
