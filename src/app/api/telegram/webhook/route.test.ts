import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('@/features/profiles/server/supabase', () => ({
  getSupabaseServerClient: () => ({ rpc: db.rpc }),
}));
import { hashTelegramCode } from '@/features/telegram-link/server/links';
import { telegramBotReplies } from '@/features/telegram-link/server/webhook';
import { POST } from './route';

const SECRET = 'webhook-secret-value';
const CODE = 'A'.repeat(43);

const call = (body: unknown, secret: string | null = SECRET) =>
  POST(
    new Request('https://rolepilot.example/api/telegram/webhook', {
      method: 'POST',
      headers: secret === null ? {} : { 'X-Telegram-Bot-Api-Secret-Token': secret },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
const message = (text: string | undefined, chat = { id: 42, type: 'private' }, updateId = 7) => ({
  update_id: updateId,
  message: { message_id: 1, from: { id: 42 }, chat, text },
});

describe('Telegram webhook', () => {
  beforeEach(() => {
    db.rpc.mockReset().mockResolvedValue({ data: 'linked', error: null });
    process.env.TELEGRAM_WEBHOOK_SECRET = SECRET;
  });

  it('answers 503 when the secret is not configured', async () => {
    delete process.env.TELEGRAM_WEBHOOK_SECRET;
    expect((await call(message(`/start ${CODE}`))).status).toBe(503);
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it.each([[null], ['wrong'], [''], [SECRET + 'x']])(
    'rejects secret %j with 401 without processing',
    async (secret) => {
      const response = await call(message(`/start ${CODE}`), secret);
      expect(response.status).toBe(401);
      expect(db.rpc).not.toHaveBeenCalled();
    },
  );

  it('does not read the body before the secret is validated', async () => {
    const request = new Request('https://rolepilot.example/api/telegram/webhook', {
      method: 'POST',
      body: 'x',
    });
    const text = vi.spyOn(request, 'text');
    expect((await POST(request)).status).toBe(401);
    expect(text).not.toHaveBeenCalled();
  });

  it.each([['not json'], ['{}'], ['{"update_id":"x"}'], [{ update_id: 1, message: { chat: 3 } }]])(
    'answers 200 empty to an invalid body %j',
    async (body) => {
      const response = await call(body);
      expect(response.status).toBe(200);
      expect(await response.text()).toBe('');
      expect(db.rpc).not.toHaveBeenCalled();
    },
  );

  it('answers 200 empty to updates that are not messages', async () => {
    const response = await call({ update_id: 5, edited_message: { text: '/start x' } });
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('');
  });

  it('consumes a valid code from a private chat and replies in the response body', async () => {
    const response = await call(message(`/start ${CODE}`));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      method: 'sendMessage',
      chat_id: 42,
      text: telegramBotReplies.linked,
    });
    expect(db.rpc).toHaveBeenCalledWith('consume_telegram_link_code', {
      p_code_hash: hashTelegramCode(CODE),
      p_chat_id: 42,
      p_update_id: 7,
    });
  });

  it('accepts the /start@bot form', async () => {
    const response = await call(message(`/start@rolepilot_test_bot ${CODE}`));
    expect((await response.json()).text).toBe(telegramBotReplies.linked);
    expect(db.rpc).toHaveBeenCalledOnce();
  });

  it.each([['already_linked'], ['expired'], ['invalid'], ['chat_taken']] as const)(
    'replies with the %s text',
    async (outcome) => {
      db.rpc.mockResolvedValue({ data: outcome, error: null });
      const body = await (await call(message(`/start ${CODE}`))).json();
      expect(body.text).toBe(telegramBotReplies[outcome]);
      expect(body.chat_id).toBe(42);
    },
  );

  it('answers 200 empty for a duplicate update', async () => {
    db.rpc.mockResolvedValue({ data: 'duplicate_update', error: null });
    const response = await call(message(`/start ${CODE}`));
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('');
  });

  it('refuses groups and never consumes the code there', async () => {
    for (const type of ['group', 'supergroup', 'channel']) {
      const body = await (
        await call(message(`/start@rolepilot_test_bot ${CODE}`, { id: -100, type }))
      ).json();
      expect(body).toEqual({
        method: 'sendMessage',
        chat_id: -100,
        text: telegramBotReplies.group,
      });
    }
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it('explains how to link when /start has no code, or the message is anything else', async () => {
    for (const text of ['/start', '/start@rolepilot_test_bot', 'oi', undefined]) {
      const body = await (await call(message(text))).json();
      expect(body.text).toBe(telegramBotReplies.missingCode);
    }
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it('stays quiet about other messages in groups', async () => {
    const response = await call(message('bom dia', { id: -1, type: 'group' }));
    expect(await response.text()).toBe('');
  });

  it.each([['short'], ['A'.repeat(44)], [`${'A'.repeat(42)}!`]])(
    'treats malformed code %j as invalid without touching the database',
    async (code) => {
      const body = await (await call(message(`/start ${code}`))).json();
      expect(body.text).toBe(telegramBotReplies.invalid);
      expect(db.rpc).not.toHaveBeenCalled();
    },
  );

  it('answers 500 on a database failure so Telegram retries', async () => {
    db.rpc.mockResolvedValue({ data: null, error: { message: 'down' } });
    expect((await call(message(`/start ${CODE}`))).status).toBe(500);
    db.rpc.mockRejectedValue(new Error('network'));
    expect((await call(message(`/start ${CODE}`))).status).toBe(500);
  });

  it('answers 500 for an unexpected database outcome', async () => {
    db.rpc.mockResolvedValue({ data: 'surprise', error: null });
    expect((await call(message(`/start ${CODE}`))).status).toBe(500);
  });

  it('never logs codes, secrets or chat ids', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((name) =>
      vi.spyOn(console, name).mockImplementation(() => undefined),
    );
    db.rpc.mockResolvedValueOnce({ data: 'linked', error: null });
    await call(message(`/start ${CODE}`));
    db.rpc.mockResolvedValueOnce({ data: null, error: { message: 'down' } });
    await call(message(`/start ${CODE}`));
    await call(message(`/start ${CODE}`), 'wrong');
    for (const spy of spies) {
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    }
  });
});
