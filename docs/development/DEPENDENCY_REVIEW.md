# Revisão de dependências (2026-12-07)

## Adoção (branch `feat/e2-resume-and-libraries`)

Ambiente conferido: Next 16.5.1, React 19.2.4, Node 22.20, Vitest 4.1.10, Zod 4.4.3, Playwright 1.x. Todas as licenças são MIT, exceto `@axe-core/playwright` (MPL-2.0, só em desenvolvimento). Nenhum serviço pago.

| Pacote                        | Tipo | Onde é usado                                                                                                          | Compatibilidade conferida                                                                       |
| ----------------------------- | ---- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `msw` 3.0.9                   | dev  | `src/test/msw/` (servidor, fixtures e handlers compartilhados); testes HTTP de Greenhouse e InHire                    | Node >= 22.12; API v3 (`onUnhandledFrame`); ambiente `node` do Vitest                           |
| `@axe-core/playwright` 4.14.1 | dev  | `e2e/support/axe.ts`; varreduras em `/jobs/manual` e `/profiles/resume`                                               | Node >= 22.12; WCAG 2.1 A/AA                                                                    |
| `react-hook-form` 7.93.0      | prod | `src/features/resume/components/resume-editor.tsx` (só nesta tela; os outros formulários seguem com `useActionState`) | React 19                                                                                        |
| `@hookform/resolvers` 7.0.12  | prod | `zodResolver(resumeFormSchema)` no editor; o mesmo schema é revalidado na Server Action                               | Zod 4                                                                                           |
| `unpdf` 3.0.0                 | prod | `src/features/resume/pdf/extract-text.ts`, importado com `import()` só quando a pessoa escolhe um arquivo             | pdf.js empacotado, sem worker; peers opcionais (`pdfjs-dist`, `@napi-rs/canvas`) não instalados |
| `@react-pdf/renderer` 4.9.2   | prod | `src/features/resume/pdf/resume-pdf.tsx`, importado com `import()` só ao clicar em "Baixar PDF"                       | React 19                                                                                        |

Sem pacote novo:

- `z.toJSONSchema` (Zod 4) agora gera o `responseJsonSchema` da análise de vaga (`ai-job-analysis/schema.ts`). Ver "Contrato do Gemini" abaixo.
- Tipos gerados do Supabase (`npm run db:types` → `src/features/profiles/types/database.generated.ts`) adotados para a tabela nova `candidate_resumes`. O resto de `database.ts` continua manual. O CI falha se o arquivo gerado divergir das migrations.

### Extrator de PDF: `unpdf` em vez de `pdfjs-dist`

| Critério                       | `pdfjs-dist` 6.5                                        | `unpdf` 3.0 (escolhido)                                                   |
| ------------------------------ | ------------------------------------------------------- | ------------------------------------------------------------------------- |
| Tamanho desempacotado          | cerca de 36 MB                                          | 2,5 MB                                                                    |
| Configuração no Next/Turbopack | exige `GlobalWorkerOptions.workerSrc` e servir o worker | nenhuma (pdf.js sem worker)                                               |
| Dependência nativa             | `@napi-rs/canvas` opcional                              | nenhuma                                                                   |
| API                            | `getDocument` + `getTextContent` por página             | `getDocumentProxy` + `extractText`                                        |
| Custo                          | parsing pode ir para um worker                          | parsing na thread principal (mitigado: 5 MB, 20 páginas, timeout de 20 s) |

O README do `unpdf` cita Node 24+. No uso real (navegador) isso não se aplica; nos testes de Vitest e Playwright em Node 22.20 a extração funcionou. O pdf.js empacotado não tem caminho com `eval`, então não existe `isEvalSupported` para desligar.

### Tamanho e carga sob demanda (build de produção)

| Pedaço                                                 | Bruto   | gzip   |
| ------------------------------------------------------ | ------- | ------ |
| Chunk do `unpdf` (pdf.js)                              | 1,37 MB | 422 KB |
| Chunk do `@react-pdf/renderer` (pdfkit, yoga, fontkit) | 1,22 MB | 437 KB |
| JS de cliente inicial de `/profiles/resume`            | 232 KB  | 69 KB  |
| JS de cliente inicial de `/jobs/manual` (referência)   | 190 KB  | 54 KB  |

Nenhum dos dois chunks de PDF aparece no manifesto de cliente da rota. O E2E confirma no navegador: antes de importar ou exportar, nenhum script baixado contém código do pdf.js ou do pdfkit; depois de cada ação, o chunk correspondente é baixado. Os cerca de 15 KB gzip a mais na rota vêm do React Hook Form, do resolver e do editor.

### Contrato do Gemini (`z.toJSONSchema`)

- O JSON Schema escrito à mão foi congelado em `src/features/ai-job-analysis/__fixtures__/gemini-response-schema.v1.json`.
- `z.toJSONSchema(aiJobAnalysisSchema, { io: 'output' })` produz exatamente esse objeto, mais a chave `$schema`, que é removida. O teste `json-schema-contract.test.ts` passou primeiro contra o schema manual e depois contra o derivado.
- O teste também garante que só aparecem palavras-chave que o contrato v1 já usava (e que o canário aceitou): `type`, `properties`, `required`, `additionalProperties`, `items`, `enum`, `const`, `minLength`, `maxLength`, `maxItems`, `minimum`, `maximum`.
- A validação em runtime continua sendo o Zod, sem mudança.
- Diferença conhecida e anterior à migração: o modelo recebe `additionalProperties: false`, mas o Zod remove chaves extras em vez de rejeitar a resposta. O teste registra esse comportamento.
- Não migrado: o contrato do dossiê (`opportunity-intelligence/schema.ts`). Ele tem derivados por provider e não foi comparado nesta rodada. Fica no formato manual.

### Limitações conhecidas

- PDF escaneado não é lido (sem OCR). A mensagem mantém a opção de colar o texto.
- Caracteres fora do WinAnsi (emoji, CJK, alguns símbolos) viram `?` no PDF exportado, porque a fonte é a Helvetica padrão. Acentos do português e setas/✓ comuns são preservados ou trocados por equivalentes.
- O PDF exportado é texto simples formatado (títulos com `# `, itens com `- `). O kit adaptado, a carta e as respostas continuam na E3.

## Avaliação anterior (contexto)

A tabela abaixo é a avaliação feita antes da adoção, mantida como histórico. As recomendações de "reavaliar" ou "não adotar" foram revistas pela decisão desta rodada.

Baseada no código, no `package.json` e no `package-lock.json` da `develop` em `fb51bf3`. Naquela rodada só entraram `@playwright/test` e a Supabase CLI (`supabase`), ambas como devDependencies de teste.

| Candidata                                                                                                 | Problema observado                                                                                                                                                                                                                              | Onde aparece                                                                                                                                  | O que já temos                                                                           | Pacote ou abordagem                                                                   | Recomendação                                                                                                                               |
| --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| MSW 3.0.9 (MIT; Node >= 22.12)                                                                            | Pouca duplicação: três testes simulam `fetch` com `vi.stubGlobal`, cada um com um contrato diferente. A Tavily fica atrás de um provider injetado e não é simulada por HTTP.                                                                    | `greenhouse/client.test.ts`, `inhire/client.test.ts`, `job-notifications/telegram.test.ts`, `research/pipeline.test.ts`                       | `vi.stubGlobal('fetch')` com `Response` nativo, fixtures pequenas                        | MSW com handlers por host                                                             | **Reavaliar** quando houver uma quarta fonte HTTP ou quando os E2E precisarem simular Greenhouse/InHire no servidor.                       |
| React Hook Form 7.93 + `@hookform/resolvers` 7.0 (MIT, aceita Zod 4)                                      | Os formulários enviam por Server Action e mostram erros vindos do servidor. Não há validação no cliente duplicada nem estado de formulário complexo. O maior (`profile-manager.tsx`, 313 linhas) só repete `error={state.fieldErrors?.x?.[0]}`. | 9 formulários com `useActionState`                                                                                                            | `useActionState` + Zod no servidor + `fieldErrors`, com envio progressivo sem JavaScript | RHF com `zodResolver` e `useFieldArray`                                               | **Reavaliar na E2** se o currículo-base usar listas dinâmicas (experiências e formação). Hoje adicionaria um segundo caminho de validação. |
| pdfjs-dist 6.5 (Apache-2.0, cerca de 36 MB desempacotado; Node >= 22.13) ou `unpdf` 3.0 (MIT, usa pdf.js) | Ainda não existe importação de currículo. O plano da E2 aceita texto colado na primeira versão.                                                                                                                                                 | `docs/DELIVERY-PLAN.md`, E2                                                                                                                   | Textarea do FeitozaUI (`Textarea` já exportado), Zod                                     | Extração no navegador com pdf.js, sem enviar o PDF ao servidor                        | **Reavaliar depois da E2 v1**, se colar texto se mostrar insuficiente. Preferir extração no cliente pelo custo zero e pela privacidade.    |
| `@react-pdf/renderer` 4.9 (MIT, aceita React 19)                                                          | A exportação do kit (E3) ainda não existe. A biblioteca exige primitives próprias (`Document`, `View`), sem HTML, Tailwind nem FeitozaUI, e duplicaria o layout.                                                                                | `docs/DELIVERY-PLAN.md`, E3                                                                                                                   | HTML/CSS com `@media print` e "Salvar como PDF" do navegador                             | Impressão via CSS                                                                     | **Não adotar.** Reavaliar só se for preciso gerar PDF no servidor (anexo ou e-mail).                                                       |
| Tipos gerados do Supabase (`supabase gen types`, já na CLI)                                               | Comparei o tipo manual `Database` com o gerado da stack local: não falta nenhuma tabela ou coluna. As diferenças são uniões literais mais estreitas, que espelham os `check` do banco, ou campos mais tolerantes a nulo. Nenhuma causa bug.     | `src/features/profiles/types/database.ts`                                                                                                     | Tipos manuais revisados a cada migration, mappers que validam valores                    | `npx supabase gen types typescript --local`                                           | **Reavaliar.** Não vale migrar agora; um check de deriva no CI pode entrar quando o schema crescer na E2.                                  |
| `z.toJSONSchema` (nativo do Zod 4, sem pacote novo)                                                       | Os contratos do Gemini existem duas vezes: o schema Zod e um JSON Schema escrito à mão.                                                                                                                                                         | `ai-job-analysis/schema.ts` (`aiJobAnalysisJsonSchema`), `opportunity-intelligence/schema.ts` (`geminiProviderDossierJsonSchema` e derivados) | Canário do contrato (`gemini-contract-canary.ts`, `npm run diagnose:gemini-contract`)    | Gerar o JSON Schema a partir do Zod, filtrando palavras-chave que o Gemini não aceita | **Reavaliar na E3**, quando surgir um terceiro contrato com o Gemini. Exige validar o subconjunto aceito pelo Gemini com o canário.        |
| `@axe-core/playwright` 4.14 (MPL-2.0)                                                                     | A Definition of Done exige acessibilidade, mas nenhum teste automatizado a verifica.                                                                                                                                                            | `docs/development/DEFINITION_OF_DONE.md`, `WORKFLOW.md`                                                                                       | Locators por role e label nos testes, revisão manual                                     | Varredura axe nas páginas do E2E                                                      | **Adotar na próxima PR de interface** (E2), agora que o Playwright existe. Não instalado nesta rodada.                                     |

## Fora da lista

- Não encontrei lacuna que justifique bibliotecas de data, estado global, requisições (React Query/SWR) ou logging. As páginas são Server Components e as mutações usam Server Actions.
