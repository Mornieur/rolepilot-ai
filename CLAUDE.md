@AGENTS.md

## Claude Code

- Estado e plano: `docs/CURRENT_STATE.md`, `docs/DELIVERY-PLAN.md` e `docs/INTEGRATIONS.md`.
- Referências de Next local, Supabase Auth/MCP, FeitozaUI, Vitest, GitHub Actions e Vercel: `docs/development/AGENT_REFERENCE.md`.
- Subagentes em `.claude/agents/`: `product-owner`, `ux-designer`, `qa-engineer`, `backend-engineer`, `frontend-engineer`, `devops-engineer` e `code-reviewer`.
- Windows: rode `npm test` a partir de `C:\Users\...` com `C:` maiúsculo se o erro conhecido do Vitest ainda se aplicar ao ambiente.
- Confira as versões e os comandos efetivos em `package.json`, no lockfile e nos workflows. Para APIs do Next, consulte a documentação da versão instalada, conforme `AGENTS.md`.

### Delegação

A sessão principal coordena a entrega. Passe a cada agente o objetivo, a base ou SHA, os arquivos sob sua responsabilidade, os critérios de aceite e a evidência esperada.

| Tarefa                                         | Quem acionar                                                                       |
| ---------------------------------------------- | ---------------------------------------------------------------------------------- |
| Correção pequena e localizada                  | Sessão principal ou implementador da área, com validação focada                    |
| Funcionalidade nova ou mudança no matching     | PO para aceite, implementador para a mudança e QA para verificar                   |
| Interface ou design system                     | Frontend implementa, UX revisa o app renderizado e QA verifica o comportamento     |
| Auth, RLS, migration, coleta ou dados pessoais | Backend implementa, revisor verifica as fronteiras e QA cobre os cenários críticos |
| CI, Vercel, Supabase remoto ou cron            | DevOps para diagnóstico e plano operacional                                        |

- Paralelize tarefas independentes. Para áreas que dependem umas das outras, combine o contrato primeiro e evite dois agentes editando o mesmo arquivo.
- O implementador roda testes focados. A sessão principal coordena a validação completa do candidato final e reaproveita evidências do mesmo SHA e de um ambiente compatível.
- UX relata o que observou no navegador, em capturas ou em traces. QA relata o que executou. O revisor relata o que encontrou no diff e nos seus chamadores. Todos indicam o que ficou sem verificação.
- O acesso a Bash ou MCP segue as permissões da tarefa e de `AGENTS.md`. A sessão principal coordena commits, push, PR e implantação conforme autorização.
- No fechamento, informe quais agentes foram acionados, o que cada um entregou e se restaram bloqueadores.

## Regras de trabalho (revisão pós-lançamento, 2026-12-08)

- **Tokens com origem única:** cores, tipografia e espaçamento vêm de uma única fonte de tokens
  semânticos, consumida pelo FeitozaUI e pelas classes Tailwind. Nada de hex avulso nas telas.
  A origem é `src/lib/design-tokens.ts`. Use as classes semânticas (`bg-surface`, `text-fg-muted`,
  `ring-focus`…); a paleta pronta do Tailwind está desligada. Os estados de botão do app ficam em
  `src/components/button-styles.ts`, e a marca aprovada, em `docs/design/brand/`.
  Registre todo desvio, com arquivo e motivo, em `docs/design/DESIGN_SYSTEM_DECISIONS.md`.
- **Critério de pronto:** passam `format:check`, lint, typecheck e testes (Vitest, Playwright e
  pgTAP quando houver banco). O axe roda nas telas tocadas, e há capturas nos temas claro e escuro.
  Registre também o que não foi verificado.
- **Testes:**
  - Use um teste real do repositório como referência e prove que o teste novo falha sem a correção.
  - Use eventos, papéis acessíveis e efeitos observáveis.
  - Não aumente timeout, não atualize snapshot e não relaxe assertion só para deixar verde.
  - Chamadas a Gemini e Tavily usam mocks; chamada real só com autorização.
- **Dependências:** não adicione biblioteca, skill externa ou ferramenta paga sem aprovação.
- **Plano em andamento:** `docs/plano-fase-3.md`. Diagnóstico e evidências da Fase 1:
  `docs/development/POST_LAUNCH_REVIEW.md`.
