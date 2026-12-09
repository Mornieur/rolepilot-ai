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
