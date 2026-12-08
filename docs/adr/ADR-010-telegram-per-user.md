# ADR-010 — Telegram vinculado por usuário

**Contexto.** Até a E4, o worker enviava todo evento `new_eligible_job` para um único chat (`TELEGRAM_CHAT_ID`). Com várias contas, as vagas de uma pessoa chegavam ao chat de outra. A E5 precisa que cada pessoa vincule o próprio chat sem copiar `chat_id` nem mexer no banco.

**Decisão.**

- **Vínculo por deep link.** Em Configurações, o servidor gera `https://t.me/<bot>?start=<código>`, em que o código é:
  - 32 bytes aleatórios em base64url, ou seja, 43 caracteres, dentro do limite oficial de 64 caracteres `[A-Za-z0-9_-]`;
  - de uso único e válido por 10 minutos;
  - guardado só como hash sha256. Gerar outro código cancela o anterior.
- **Recebimento por webhook** (`POST /api/telegram/webhook`), e não por `getUpdates`. A Vercel Hobby não mantém processo e o cron roda de hora em hora, então o vínculo por polling demoraria até uma hora. O webhook:
  - confere o cabeçalho `X-Telegram-Bot-Api-Secret-Token` antes de ler o corpo;
  - aceita só chat privado;
  - responde no corpo da própria resposta (`sendMessage`), sem chamada extra à API.
- **Consumo atômico no banco.** `consume_telegram_link_code`:
  - registra o `update_id`, e um update repetido não tem efeito;
  - consome o código ativo;
  - recusa um chat já ligado a outra conta.

  Cada conta tem no máximo um chat, e cada chat pertence a no máximo uma conta. Reconectar atualiza `linked_at`.

- **Roteamento no envio.** O destinatário é o dono (`candidate_profiles.user_id`) do perfil do evento, resolvido a cada tentativa. Não existe chat global nem fallback. Um admin que vê outro perfil não recebe por ele. O outbox registra estados explícitos:
  - perfil sem dono ou conta sem vínculo: `skipped/recipient_not_linked`;
  - evento criado antes do vínculo atual, inclusive após reconexão: `skipped/created_before_link`. Assim, vincular não dispara um lote antigo.
- **Transição.** A migration converte os eventos `pending` existentes em `skipped/created_before_link`. Entregues, falhos e já ignorados não mudam.
- **Desvincular** apaga o vínculo e invalida os códigos ativos. Os envios seguintes viram `recipient_not_linked`.
- As tabelas de vínculo, códigos e updates processados têm RLS sem políticas, e as funções só podem ser executadas pela service role. Código, segredo e `chat_id` não aparecem em logs nem na interface.

**Consequências.**

- **Garantia de entrega:** continua "pelo menos uma vez", nunca "exatamente uma". Quem desvincula entre a resolução do chat e o envio ainda pode receber aquela mensagem.
  - Se o Telegram aceita a mensagem e a gravação seguinte falha, uma nova tentativa pode duplicar o envio.
  - Um chat que bloqueou o bot conta como falha de envio (`unauthorized`), com até 3 tentativas. O vínculo não é removido sozinho.
- **Mudança de vínculo entre tentativas:** a tentativa seguinte usa o vínculo atual. Se a pessoa desvinculou, o evento vira `recipient_not_linked`. Se reconectou, o evento, que é anterior ao novo vínculo, vira `created_before_link`.
- **Implantação:** o webhook é registrado manualmente, uma vez, com `setWebhook` e o segredo. Webhook e `getUpdates` não convivem no Telegram.
- A frequência de envio não muda. Digest diário, grupos, canais e vários chats por conta ficam para depois.
