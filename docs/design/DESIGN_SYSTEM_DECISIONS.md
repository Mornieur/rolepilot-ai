# Decisões do design system

Registro curto: cada decisão vem com o motivo. Os tokens, os estados de botão, o padrão de
carregamento e o menu serão definidos na Fase 3 (`docs/plano-fase-3.md`) e registrados aqui quando
forem aplicados.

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

### Desvios conhecidos, para a Fase 3

- Classes Tailwind com cores fixas (`sky-*`, `slate-*`, `cyan-*`) nas telas tocadas. Esperam a origem
  única de tokens.
- `src/app/page.tsx` ainda usa um bloco de erro próprio para a falha ao carregar os perfis. Deve passar
  a usar o mesmo componente de falha.
