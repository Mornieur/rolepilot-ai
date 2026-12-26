# Decisões do design system

Registro curto: cada decisão vem com o motivo. A identidade aprovada (monograma, logos e prancha
dos temas) está em `docs/design/brand/`; a prancha é referência de estilo e hierarquia, não de
conteúdo.

## Fase 1 (2026-12-08)

| Decisão                                                                                                                                                                                                                                                                                      | Motivo                                                                                                    |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| **Falha por seção.** `SectionFailureNotice` (`src/components/section-failure.tsx`) aparece só na região que falhou e mostra operação, código e referência. Para permissão, o aviso oferece "Ver seus perfis" e "Entrar de novo". Para falhas transitórias e erros, oferece "Tentar de novo". | Uma falha não pode apagar a página inteira. A referência permite achar o registro no log sem expor dados. |
| **Nada de "sem decisão" quando a leitura falhou.** Uma decisão que não foi lida aparece como "Decisão indisponível" ou "Decisão desconhecida", e os controles ficam ocultos.                                                                                                                 | Mostrar "sem decisão" seria um dado falso e deixaria a pessoa sobrescrever uma decisão real.              |
| **Cada número com o seu universo.** "Vagas ativas", "Encerradas (fora das contagens)", "Salvas entre as compatíveis" e "Salvas (todas as ativas)".                                                                                                                                           | A mesma palavra com dois valores diferentes confundia quem lia (revisão de UX, B2).                       |
| **Selos de ciclo de vida.** "Encerrada na fonte" e "Em verificação: ausente da última coleta completa", este com uma explicação no `title`.                                                                                                                                                  | Separa a vaga que fechou da vaga que pode ter sumido por um instante da fonte.                            |
| **Vaga encerrada sem chamada de candidatura.** O histórico continua visível, mas a pesquisa, o kit e a análise nova somem da interface, e o servidor também os recusa.                                                                                                                       | Evita incentivar a candidatura a uma vaga fechada e gastar chamadas pagas.                                |
| **"Mostrar encerradas"** é um link com `closed=1` e âncora para a seção de encerradas.                                                                                                                                                                                                       | Preserva o perfil na URL, e o clique leva direto ao resultado.                                            |
| **Permissão em páginas de admin** (`src/components/admin-required.tsx`). Quem não é admin vê um aviso com link para o início, em vez de uma página de erro.                                                                                                                                  | Permissão negada é um estado esperado, não uma falha.                                                     |

## Fase 2 (2026-12-08)

| Decisão                                                                                                                                                                           | Motivo                                                                                                                      |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **Filtros do perfil em três grupos.** Cada grupo é um `fieldset` com legenda: Obrigatório (descarta), Preferido (soma pontos) e Excluir (descarta), com uma frase sobre o efeito. | A pessoa vê o que cada campo faz antes de salvar. O leitor de tela anuncia o grupo.                                         |
| **"Ver impacto" é um botão secundário** que não envia o formulário. O resultado aparece numa região `role="status"` e diz "nada foi salvo".                                       | Mostra o efeito do filtro antes de salvar sem apagar as edições, porque o React reinicia o formulário depois de uma action. |
| **Senioridade continua só na nota por padrão.** Descartar por ela é uma opção explícita.                                                                                          | Evita perder vagas boas sem perceber.                                                                                       |
| **"Motivo principal de descarte"** conta cada vaga uma vez, e a lista de todos os bloqueios fica à parte.                                                                         | Assim a soma bate com o total de descartadas.                                                                               |

### Desvios conhecidos, para a Fase 3

- ~~Classes Tailwind com cores fixas nas telas tocadas.~~ Resolvido na Fase 3.
- `src/app/page.tsx` ainda usa um bloco de erro próprio para a falha ao carregar os perfis. Deve passar
  a usar o mesmo componente de falha. Continua pendente.

## Fase 3 (2026-12-08)

### Tokens

**Origem única:** `src/lib/design-tokens.ts`. Dela saem as variáveis `--rp-*`, para os dois temas, e
as cores do Tailwind (`bg-surface`, `text-fg-muted`, `ring-focus`…). O FeitozaUI recebe aliases
`--fz-* → --rp-*`, gerados por `src/lib/feitoza-theme.ts`. Os blocos do `globals.css` ficam entre
marcadores, e `design-tokens.test.ts` e `feitoza-theme.test.ts` falham se eles se desviarem da origem.
O tema do Tailwind começa com `--color-*: initial`, então uma classe da paleta pronta, como
`text-sky-700`, não gera CSS.

| Token                                                                           | Escuro             | Claro              | Origem                                                                                |
| ------------------------------------------------------------------------------- | ------------------ | ------------------ | ------------------------------------------------------------------------------------- |
| canvas, chrome, surface, line, fg, fg-muted, primary, primary-hover, on-primary | conforme a prancha | conforme a prancha | paleta aprovada, sem alteração                                                        |
| primary-pressed                                                                 | #06B6D4            | #164E63            | estado pressionado, um passo além do hover                                            |
| primary-subtle                                                                  | ciano 12%          | #DDF6FA            | item de menu ativo, como na prancha                                                   |
| link                                                                            | = primary          | = primary          | substitui os azuis avulsos de links                                                   |
| focus                                                                           | #67E8F9            | #0E7490            | anel de foco com 3:1 ou mais em todo fundo                                            |
| fg-subtle                                                                       | #8B9AB0            | #5B6779            | ajuda e placeholder com 4.5:1 ou mais                                                 |
| line-strong                                                                     | #6B7C94            | #7A8BA0            | contorno de controles com 3:1 (WCAG 1.4.11)                                           |
| success, info (claro)                                                           | —                  | #116B3A, #0B6680   | escurecidos: o badge do FeitozaUI pinta o texto sobre 9% da própria cor (4.4:1 antes) |
| brand, on-brand                                                                 | #22D3EE / #0F172A  | iguais             | monograma RP, igual nos dois temas                                                    |

Os contrastes medidos ficam em `src/lib/design-tokens.test.ts`: texto 4.5:1 em canvas, chrome, surface
e surface-sunken; texto sobre ação em repouso, hover e pressionado; item ativo do menu; foco e
contornos com 3:1. Nenhum valor da paleta aprovada mudou.

### Decisões

| Decisão                                                                                                                                                                                                                                         | Motivo                                                                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A cor de destaque do FeitozaUI (coral) vira o ciano primário.** `accent.brand` aponta para `primary`.                                                                                                                                         | A identidade aprovada tem uma cor de marca só.                                                                                                              |
| **Todo papel de fonte do FeitozaUI usa a Geist Sans**, inclusive rótulos e badges (papel `data`). A monoespaçada (Geist Mono) fica com o app, por `font-mono`, para IDs e dados técnicos.                                                       | O FeitozaUI pede Inter, Outfit e JetBrains Mono, que o app não carrega. Os papéis `code` e `data` têm a mesma família, então o CSS não consegue separá-los. |
| **Geist via `next/font/google`**, auto-hospedada no build.                                                                                                                                                                                      | Sem requisição ao Google a partir do navegador, e o build valida o download.                                                                                |
| **Um cabeçalho em toda largura**, com o botão de menu e a marca à esquerda e o sino à direita, como na prancha.                                                                                                                                 | O sino precisava ir para o canto superior direito, e o botão de recolher fica sempre no mesmo lugar.                                                        |
| **Sino só para admin**, como link com `aria-label="Notificações"`, sem badge. Saiu da lista "Análises".                                                                                                                                         | Pedido da Fase 3. Não há contagem de não lidas para mostrar.                                                                                                |
| **Um único botão de recolher**, que troca de nome ("Recolher menu"/"Expandir menu") e de ícone e mantém o foco.                                                                                                                                 | Antes havia dois botões, e o foco saltava de um para o outro.                                                                                               |
| **A barra lateral anima largura e visibilidade (200 ms).** Recolhida, ela fica `inert` e invisível. A gaveta do celular entra e sai deslizando (200 ms), com `@starting-style`. Sob `prefers-reduced-motion`, as transições ficam instantâneas. | Entrada e saída fluidas sem tirar o menu da ordem de tabulação errada.                                                                                      |
| **Estados de botão em `src/components/button-styles.ts`** (contorno, ícone, primário e link), todos com hover, `focus-ring`, `active:` e desabilitado. O `focus-ring` (`globals.css`) é um contorno de 2 px na cor `focus`.                     | Um só padrão para os poucos botões que o app estiliza. O resto usa o `Button` do FeitozaUI.                                                                 |
| **Avaliar vagas navega no cliente, numa transição.** O botão vira "Avaliando…" com `aria-busy`, e só a região de resultados mostra o skeleton, com `role="status"`. O roteador do Next fica só com a última navegação.                          | Feedback imediato, sem recarregar o documento. Menu, cabeçalho e formulário continuam utilizáveis.                                                          |
| **O `loading.tsx` de Avaliar** mostra o cabeçalho real e o mesmo skeleton.                                                                                                                                                                      | Quem chega de outra página vê o título na hora.                                                                                                             |

### Desvios do FeitozaUI (com arquivo e motivo)

- Contorno dos campos: a regra própria em `globals.css` saiu. O FeitozaUI 0.4 tem o papel `border.control`,
  que aponta para `line-strong`.
- `src/lib/feitoza-theme.ts`: as fontes do FeitozaUI ainda são trocadas por um plugin do styled-components,
  porque o pacote não tem variável de fonte. As cores usam as variáveis oficiais `--fz-*`.
- `src/features/application-kit`, `resume`, `telegram-link` e `job-evaluation`: alguns botões usam
  `aria-disabled` ou continuam ativos com `PendingLabel`, e não `loading`. O `loading` desabilita o botão,
  e o foco do teclado se perderia.
- `src/components/app-shell.tsx`: cabeçalho, menu e gaveta continuam sendo HTML próprio com classes de
  token. O catálogo do FeitozaUI não tem um componente de navegação.
- `src/features/resume/components/resume-import.tsx`: o seletor de arquivo é um `input` nativo com rótulo
  estilizado por token. O FeitozaUI não tem seletor de arquivo.
- `src/features/resume/pdf/resume-pdf.tsx`: as cores do PDF continuam em hex. O PDF não segue o tema
  da tela.
- `src/features/opportunity-intelligence/components/opportunity-dossier.tsx`: o `Badge` das categorias da
  empresa quebra linha (`whitespace-normal!`). O FeitozaUI corta o texto em uma linha, e a pesquisa
  devolve frases de até 80 caracteres, que alargavam a página no celular.

### Diferenças em relação à prancha

- A prancha mostra um avatar no canto superior direito. O app não guarda foto, então o nome da conta,
  o tema e "Sair" continuam no rodapé do menu.
- A prancha mostra só quatro itens de menu. O app mantém todos os grupos e rotas atuais.
- A busca da Caixa na prancha não existe no app. Os filtros atuais (perfil, status, prioridade e
  empresa) foram mantidos.

## Botões e fluxo (2026-12-25)

Revisão das 14 telas em celular e computador, nos dois temas. Paleta, tipografia e marca não mudaram.

| Decisão                                                                                                                                                                                           | Motivo                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| **Um botão preenchido por cartão, o que leva à vaga.** “Ver vaga” é primário na Caixa e em Avaliar; “Salvar” fica ao lado e as outras decisões, em “Mais ações”.                                  | A prancha pede essa hierarquia. Antes, quatro botões iguais disputavam com um link pequeno. |
| **Em Vagas, “Ver vaga” é secundário.**                                                                                                                                                            | São até 50 cartões por página, e o botão preenchido se repetiria em todos.                  |
| **Página da vaga com quatro etapas** (analisar, pesquisar, gerar o currículo, candidatar-se), com a próxima em destaque. O que já foi feito vira botão secundário.                                | A ordem existia, mas só aparecia como texto.                                                |
| **Conteúdo longo começa recolhido** (`src/components/disclosure.tsx`, um `details` nativo): cálculo da nota, partes da pesquisa, carta, respostas e evidências. Resumo e currículo ficam abertos. | A página passava de várias telas de rolagem no celular.                                     |
| **“Já me candidatei”** é o nome do botão; “Candidatada” continua sendo o estado. O botão também aparece no fim da página da vaga.                                                                 | Botão diz a ação; etiqueta diz a situação.                                                  |
| **Um nome por ação:** “Ver vaga” abre a vaga no RolePilot e “Ver anúncio original” abre a fonte.                                                                                                  | Eram seis nomes para duas ações.                                                            |
| **Filtros da Caixa recolhidos no celular**, com a quantidade de filtros ativos no botão.                                                                                                          | A primeira vaga ficava fora da tela.                                                        |
| **Configurações fixo no rodapé do menu.**                                                                                                                                                         | Em tela baixa, sumia na rolagem.                                                            |
| **Perfis e Empresas usam o cabeçalho das outras telas**, com a lista visível e o cadastro recolhido (aberto quando ainda não há nada).                                                            | O formulário inteiro vinha antes do que já existia.                                         |
| **O foco volta ao botão da decisão** depois da resposta do servidor.                                                                                                                              | O `loading` do FeitozaUI desabilita o botão e o navegador solta o foco.                     |

Desvios: `primaryLink` e `secondaryLink` (`button-styles.ts`) copiam a forma do `Button`, porque o
FeitozaUI 0.4 não renderiza link com aparência de botão; `disclosure.tsx` é próprio porque o catálogo
não tem um componente de seção recolhível.
