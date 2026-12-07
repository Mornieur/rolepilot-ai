@AGENTS.md

## Claude Code

- Estado e plano: `docs/CURRENT_STATE.md` (seção “Auditoria”), `docs/DELIVERY-PLAN.md`, `docs/INTEGRATIONS.md`.
- Onde consultar Next local, Supabase Auth/MCP, FeitozaUI, Vitest, Actions e Vercel: `docs/development/AGENT_REFERENCE.md`.
- Subagentes do projeto em `.claude/agents/`: product-owner, ux-designer, qa-engineer (somente leitura), backend-engineer, frontend-engineer, devops-engineer. Acione apenas os necessários para cada entrega.
- Windows: rode `npm test` a partir de `C:\Users\...` (C maiúsculo); com drive minúsculo o Vitest falha em todas as suítes.
- Stack: Next.js 16 (App Router, `src/proxy.ts`), React 19, Supabase (Auth + RLS), Gemini (`@google/genai`), Tavily, Telegram, FeitozaUI + styled-components, Vitest, deploy Vercel Hobby e cron via GitHub Actions.
