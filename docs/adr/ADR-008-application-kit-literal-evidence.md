# ADR-008 — Kit de candidatura feito só de trechos literais

**Contexto.** A E3 gera currículo adaptado, carta e respostas a partir do currículo-base e da vaga. Validar prosa livre do modelo não é confiável: uma referência válida ou um número isolado não tornam a frase inteira verdadeira.

**Decisão.**

- O currículo-base é dividido de forma determinística em seções (`# `), blocos (linhas de cargo/empresa seguidas dos itens `- `) e unidades com IDs (`S*`, `B*`, `U*`). O cabeçalho (nome e contato) não vai ao modelo.
- O Gemini devolve só IDs e citações literais da vaga, num contrato estrito sem campos de texto livre:
  - ordem das seções e blocos;
  - itens mantidos dentro do próprio bloco;
  - requisitos citados da vaga com IDs de evidência;
  - IDs de evidência por pergunta.
- O servidor valida cada ID. Item que muda de bloco, ID inexistente, duplicado ou campo extra invalidam a resposta inteira. Uma citação que não está literalmente na vaga é descartada.
- O texto exibido vem só de:
  - linhas do currículo copiadas literalmente;
  - citações da vaga verificadas;
  - título da vaga e empresa vindos do banco;
  - modelos fixos em pt-BR.
- Perguntas pessoais (salário, disponibilidade, autorização de trabalho, visto, mudança, documentos, dados sensíveis) são detectadas por regra, não vão ao modelo e ficam como "Precisa da sua resposta". Uma pergunta sem evidência recebe o mesmo tratamento.
- O PDF do currículo adaptado reaproveita o `@react-pdf/renderer` da E2, e não a impressão via CSS prevista no plano.

**Revisão (2026-12-23).** A regra "duplicado invalida a resposta inteira" derrubava o kit por deslizes que não criam fato nenhum. Agora `repairKitSelection` corrige, antes da validação estrita:

- IDs repetidos e listas acima do limite;
- linhas do próprio bloco listadas como itens;
- citações fora de 12 a 200 caracteres (descartadas e contadas).

ID inexistente, item ou bloco movido e campo extra continuam invalidando tudo. O limite de saída subiu de 2.048 para 8.192 tokens, e uma resposta cortada tem mensagem própria. Requisito sem evidência é exibido como "Evidência não encontrada" e nunca entra na carta. A pessoa pode editar o currículo da vaga: a edição fica em `kit.editedResume`, ao lado da versão gerada, sem migration.

Em currículo sem `# `, títulos usuais ("Experiência") abrem seções. Sem eles, as linhas do topo até o último dado de contato formam o cabeçalho e não vão ao modelo. Um nome sem nenhum contato por perto ainda pode ir.

**Consequências.

- Nenhum fato fora do currículo-base pode aparecer no kit.
- A carta é um rascunho curto e pouco natural, avisado como tal na interface. Uma reescrita em prosa controlada fica para depois de uso real (P1).
- Um currículo sem estrutura (`#`, `-`) gera um kit parecido com o original.
