# Plano da Fase 3 — Interface (e ajustes guardados para depois)

Registrado em 2026-12-08. Junta os dois complementos aprovados pela usuária para a Fase 3. Trabalhe a
partir deste arquivo: ele não depende do histórico da conversa.

## Ordem e limites

1. **Ordem das PRs:**
   - Fase 1 (dados corretos, PR aberta).
   - Fase 2 (filtro e matching), criada a partir da Fase 1 e com a dependência declarada.
   - Fase 3 (interface).
   - Uma PR por fase. Nada desta lista atrasa o hotfix funcional nem muda essa ordem.
2. **Limites:**
   - A usuária faz o merge.
   - Sem deploy, sem migração remota e sem mudanças em produção.
   - O cron de produção está pausado: não reative nada.
   - Sem chamada real ao Gemini sem autorização e sem reanálise em massa.
   - Mudanças no pacote FeitozaUI exigem uma proposta própria.
   - Não adicione biblioteca sem aprovação.
3. **Pré-condição.** Antes de começar, a prancha aprovada da Caixa, a fonte Geist e o monograma RP
   precisam estar no repositório. Se faltar algum, pare e pergunte. Não invente a referência.
   - Em 2026-12-08, os SVGs (favicon e os logos dos temas claro e escuro) e a prancha de temas foram
     enviados pela usuária na conversa, mas ainda não estão no repositório.
   - A Geist não está instalada.
4. **Equipe:**
   - O frontend implementa.
   - A UX revisa a tela em execução.
   - A QA verifica o comportamento sob latência.
   - Use o `code-reviewer` em mudanças transversais no tema ou no contrato do Gemini.

## A. Marca

- **Monograma RP:** vai no cabeçalho e no favicon. No app, o símbolo SVG fica ao lado do texto
  "RolePilot AI", que segue a tipografia e a cor do tema.
- **Favicon:** encontre os ícones e os metadados atuais e substitua o favicon certo. Confira a
  legibilidade em 16 e 32 px e na aba do navegador.
- **Prancha de temas:** é referência de estilo e hierarquia, não de conteúdo. Preserve rotas,
  funções e navegação.

## B. Tokens: uma única origem, consumida pelo FeitozaUI e pelo Tailwind

| Token            | Escuro  | Claro   |
| ---------------- | ------- | ------- |
| Fundo            | #0B1018 | #F4F7FA |
| Menu e cabeçalho | #0F172A | #FFFFFF |
| Cartão           | #151E2E | #FFFFFF |
| Borda            | #2A3649 | #D4DEE8 |
| Texto principal  | #F1F5F9 | #0F172A |
| Texto secundário | #A8B6C9 | #475569 |
| Ação primária    | #22D3EE | #0E7490 |
| Hover            | #67E8F9 | #155E75 |
| Texto da ação    | #0B1018 | #FFFFFF |

- **Antes de mudar:** confira a divisão real entre Tailwind, FeitozaUI e styled-components.
  - Preserve o registry e o comportamento SSR atual.
  - Mapeie a paleta para uma origem de tokens semânticos que os componentes FeitozaUI e as classes
    Tailwind do app possam consumir.
  - Revise `src/app/globals.css`, `src/lib/feitoza-theme.ts` e o teste que verifica o bloco de
    variáveis geradas (`src/lib/feitoza-theme.test.ts`).
- **Cores avulsas:** elimine os azuis soltos de botões e links e corrija as cores concorrentes nas
  telas tocadas.
- **Primeira pintura:** preserve o tema salvo no primeiro carregamento e o fallback do sistema.
- **Estados:** hover, foco visível, pressionado, carregando e desabilitado em todos os botões.
- **Contraste:** valide texto, ícones, foco e limites de controles nos dois temas. Revise o tema
  claro com o contraste medido. Se precisar ajustar um valor aprovado, registre o token e o motivo.

## C. Tipografia, Caixa como referência e menu

- **Geist Sans** na interface:
  - títulos com peso 600 a 700;
  - texto corrido com 15 a 16 px;
  - rótulos de formulário com 14 px e peso 500;
  - fonte monoespaçada só para IDs e dados técnicos.
- **Caixa aprovada:** é a referência de tipografia, superfícies, botões e foco. Faça o equivalente
  nos dois temas, com a Geist e o monograma RP.
  - Liste os desvios do design system com arquivo e motivo.
  - Use o catálogo de componentes do projeto antes de criar um componente paralelo.
  - Não adote shadcn nem um gerador visual como fonte de código da interface nesta rodada.
- **Menu:**
  - entrada e saída fluidas, com transição de 150 a 250 ms e respeito ao movimento reduzido;
  - botão de recolher redesenhado;
  - teclado, gaveta no celular e foco preservados.
- **Sino de admin:** fica no canto superior direito, como link e sem badge de não lidas.
- **Estados de navegação e skeletons:** na nova paleta (`useLinkStatus`, `loading.tsx`).

## D. Avaliar vagas: carregamento na página

- Só o painel de resultados carrega. Menu, cabeçalho e seletor continuam disponíveis.
- Skeleton com progresso em etapas, anunciado por `aria-live`.
- Proteção contra resposta atrasada de uma troca anterior.
- **Investigação:**
  - Use a documentação do Next instalada (`node_modules/next/dist/docs/`).
  - Primeiro, rode o fluxo com o Playwright existente e latência controlada. Verifique:
    - feedback imediato;
    - carregamento na região do resultado;
    - URL do perfil;
    - duas trocas rápidas.
  - Se o trace deixar dúvida de renderização, faça um piloto separado com next-browser, só se
    estiver disponível ou se a instalação tiver sido autorizada.
  - Compare o que cada ferramenta esclareceu e encerre a sessão local ao terminar.

## E. Testes escritos com IA

- Passe um teste real do repositório como referência e descreva o comportamento que deve falhar
  antes da correção.
- **Ferramentas, nas versões instaladas:**
  - Vitest e React Testing Library;
  - Playwright para fluxos;
  - pgTAP para regras do banco.
- Use eventos, papéis acessíveis e efeitos observáveis.
- Não aumente timeout, não atualize snapshots e não relaxe assertions só para deixar o teste verde.
- Não instale skills externas nem ferramentas pagas.

## F. Revisão dos fluxos do Gemini

- Mapeie a análise manual, o dossiê e o kit. Para cada um, separe o que é schema, o que é validação
  de servidor e o que é regra de produto.
- **Saída a conferir:**
  - pt-BR em todo texto gerado;
  - citações preservadas;
  - separação entre preferência de busca e experiência comprovada.
- Reaproveite os contratos Zod existentes. Não refatore o dossiê só para uniformizar o código, se
  não houver ganho verificável.
- Use mocks localmente. Chamadas reais só com autorização.

## G. Entrega da Fase 3

- **Verificação:** temas claro e escuro, desktop e celular, com mouse, teclado e latência simulada.
- **A PR inclui:**
  - capturas antes e depois;
  - os tokens aplicados;
  - os resultados de Playwright, axe e CI;
  - as diferenças relevantes em relação à prancha;
  - o resultado do piloto do item D.
- **Ao fim de cada fase:**
  - atualize `CLAUDE.md` e as definições dos agentes;
  - registre as decisões de design em `docs/design/DESIGN_SYSTEM_DECISIONS.md`, com o motivo de
    cada uma;
  - não edite o trecho entre os marcadores `nextjs-agent-rules` do `AGENTS.md`.

## Próxima etapa, fora das fases

- **Cobertura de fontes:** aumentar as empresas monitoradas com vagas de front-end, sem relaxar o
  filtro, e revisar o board da Nubank, que está sem vagas. Ver `docs/development/POST_LAUNCH_REVIEW.md`,
  seção 4.
- **Fluxos do Gemini:** fazer a revisão do item F. A validação do texto real só acontece com uma
  chamada autorizada.
