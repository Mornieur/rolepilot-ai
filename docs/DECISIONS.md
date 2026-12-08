# Decisões vigentes

- Produto pessoal para Maria e Flávia, preparado para múltiplos perfis e futura multi-tenancy.
- Supabase é a persistência atual; Greenhouse é o primeiro adaptador.
- Regras determinísticas vêm antes da interpretação por IA.
- Gemini Developer API gratuita é o runtime aprovado e atual; OpenAI foi removido.
- Análises Gemini bem-sucedidas preservam histórico por perfil/vaga; reanálise é sempre manual e o resultado salvo contém apenas domínio validado e metadados seguros de execução.
- Sem custo obrigatório, cobrança automática ou fallback pago.
- Kit de candidatura (E3) é montado só com trechos literais do currículo-base, citações literais da vaga e modelos fixos; o Gemini apenas seleciona e ordena por IDs validados no servidor (ADR-008). Geração sempre manual, histórico por perfil/vaga com impressão digital do currículo, nada é enviado.
- Acompanhamento de candidaturas (E4) fica separado da triagem: a decisão `applied` abre uma candidatura por perfil/vaga, com etapas próprias e histórico só de acréscimo; `rejected` da triagem ("Não tenho interesse") não é recusa da empresa. Correção de engano por evento de desfazer, sem apagar histórico (ADR-009).
- Notificações do Telegram por usuário (E5): cada conta vincula o próprio chat privado por deep link de uso único recebido via webhook com segredo; o destinatário é o dono do perfil no momento do envio, sem chat global nem fallback; eventos sem vínculo ou anteriores ao vínculo ficam `skipped` com classificação explícita (ADR-010).

Veja `docs/adr/` para o registro de decisões.
