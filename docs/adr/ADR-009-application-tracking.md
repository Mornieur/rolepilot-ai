# ADR-009 — Acompanhamento de candidaturas separado da triagem

**Contexto.** Até a E3, `job_user_statuses` guardava uma única decisão por perfil e vaga: `saved`, `ignored`, `applied` ou `rejected`. A decisão `rejected` é triagem da própria pessoa (na Caixa, o rótulo é "Não tenho interesse") e não indica recusa da empresa. A E4 precisa acompanhar o processo depois da candidatura, com histórico e notas, sem perder as decisões existentes.

**Decisão.**

- A triagem continua em `job_user_statuses`. A candidatura passa a ficar em `job_applications`, uma por perfil e vaga, com a etapa atual: `applied` (Candidatada), `interview` (Entrevista), `offer` (Proposta), `rejected` (Recusada, pela empresa) ou `withdrawn` (Desistência).
- Marcar a decisão `applied` abre a candidatura por gatilho no banco. Repetir `applied`, ou mudar a triagem depois, não altera nem remove a candidatura.
- O histórico (`job_application_events`) é só de acréscimo. Cada evento tem tipo, etapa de origem, etapa de destino e horário: `created`, `imported`, `change` ou `correction`. A etapa atual é sempre o destino do evento mais recente.
- Mudanças de etapa passam por funções no banco que:
  - travam a linha da candidatura;
  - tratam o reenvio pelo `request_id`;
  - recusam a mudança quando a etapa esperada não confere (outra aba mudou antes).
- Para corrigir um engano, "Desfazer última mudança" registra um evento `correction` que volta à etapa anterior. Funciona em pilha, uma mudança por vez, e nenhum evento é apagado.
- As notas continuam em `job_user_statuses.notes`, a coluna que já existia, com até 2.000 caracteres. Salvar uma decisão não apaga mais as notas.
- Na migration, as decisões `applied` antigas viram candidaturas com `applied_at` nulo e um evento `imported`. Nenhuma data existente representa o momento da candidatura: `updated_at` muda a cada nova gravação da decisão.
- A política `job_user_statuses_owned` passa a exigir também que a vaga seja visível ao perfil. A mesma regra vale, por gatilho, para qualquer escrita em decisões e candidaturas, inclusive pela service role. Pessoas só leem candidaturas e eventos; a escrita passa pelo servidor, que autoriza antes.

**Consequências.**

- Candidaturas antigas aparecem com "Data da candidatura desconhecida".
- Uma candidatura marcada por engano continua no acompanhamento mesmo se a triagem mudar. Remover candidaturas fica para depois do uso real.
- Datas retroativas, lembretes e notificações (E5) estão fora desta decisão.
