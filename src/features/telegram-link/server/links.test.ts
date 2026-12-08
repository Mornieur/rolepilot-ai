import { createHash } from 'node:crypto';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('@/features/profiles/server/supabase', () => ({
  getSupabaseServerClient: () => ({ rpc: db.rpc, from: db.from }),
}));
import { TELEGRAM_START_CODE_PATTERN } from '@/features/telegram-link/types';
import {
  TelegramLinkDataError,
  createTelegramLinkCode,
  getLinkedTelegramChatId,
  getTelegramLinkStatus,
  hashTelegramCode,
  resolveTelegramRecipient,
  unlinkTelegram,
} from './links';

// from(table) -> select -> eq -> maybeSingle chain returning the table's canned answer.
const tables = (answers: Record<string, { data: unknown; error?: unknown }>) =>
  db.from.mockImplementation((table: string) => {
    const result = { error: null, ...answers[table] };
    const chain = { select: () => chain, eq: () => chain, maybeSingle: async () => result };
    return chain;
  });

describe('telegram links', () => {
  beforeEach(() => {
    db.rpc.mockReset();
    db.from.mockReset();
    process.env.TELEGRAM_BOT_TOKEN = 'bot-token';
    process.env.TELEGRAM_BOT_USERNAME = 'rolepilot_test_bot';
  });

  it('hashes with sha256 hex', () => {
    expect(hashTelegramCode('abc')).toBe(createHash('sha256').update('abc').digest('hex'));
  });

  it('creates a base64url code, stores only its hash and returns the deep link', async () => {
    db.rpc.mockResolvedValue({ data: '2026-12-11T10:10:00+00:00', error: null });
    const result = await createTelegramLinkCode('user-1');
    const code = new URL(result.url).searchParams.get('start') ?? '';
    expect(result.url).toBe(`https://t.me/rolepilot_test_bot?start=${code}`);
    expect(code).toMatch(TELEGRAM_START_CODE_PATTERN);
    expect(result.expiresAt).toBe('2026-12-11T10:10:00+00:00');
    expect(db.rpc).toHaveBeenCalledWith('create_telegram_link_code', {
      p_user_id: 'user-1',
      p_code_hash: hashTelegramCode(code),
      p_ttl_seconds: 600,
    });
    expect(JSON.stringify(db.rpc.mock.calls)).not.toContain(code);
  });

  it('generates a different code each time and accepts a leading @ in the username', async () => {
    process.env.TELEGRAM_BOT_USERNAME = '@rolepilot_test_bot';
    db.rpc.mockResolvedValue({ data: '2026-12-11T10:10:00+00:00', error: null });
    const [a, b] = [await createTelegramLinkCode('u'), await createTelegramLinkCode('u')];
    expect(a.url.startsWith('https://t.me/rolepilot_test_bot?start=')).toBe(true);
    expect(a.url).not.toBe(b.url);
  });

  it('fails controlled when unconfigured or when the database fails', async () => {
    delete process.env.TELEGRAM_BOT_USERNAME;
    await expect(createTelegramLinkCode('u')).rejects.toBeInstanceOf(TelegramLinkDataError);
    expect(db.rpc).not.toHaveBeenCalled();
    process.env.TELEGRAM_BOT_USERNAME = 'bot';
    db.rpc.mockResolvedValue({ data: null, error: { message: 'secret detail' } });
    await expect(createTelegramLinkCode('u')).rejects.toThrow('indisponível');
  });

  it('reports the link status without the chat id', async () => {
    tables({ telegram_links: { data: { linked_at: '2026-12-10T00:00:00Z' } } });
    await expect(getTelegramLinkStatus('u')).resolves.toEqual({
      linked: true,
      linkedAt: '2026-12-10T00:00:00Z',
      available: true,
    });
    tables({ telegram_links: { data: null } });
    delete process.env.TELEGRAM_BOT_TOKEN;
    await expect(getTelegramLinkStatus('u')).resolves.toEqual({
      linked: false,
      linkedAt: null,
      available: false,
    });
  });

  it('unlinks through the rpc and reports failures', async () => {
    db.rpc.mockResolvedValue({ error: null });
    await unlinkTelegram('u');
    expect(db.rpc).toHaveBeenCalledWith('unlink_telegram', { p_user_id: 'u' });
    db.rpc.mockResolvedValue({ error: { message: 'x' } });
    await expect(unlinkTelegram('u')).rejects.toBeInstanceOf(TelegramLinkDataError);
  });

  it('resolves the recipient through the profile owner', async () => {
    tables({
      candidate_profiles: { data: { user_id: 'owner' } },
      telegram_links: { data: { chat_id: 12345, linked_at: '2026-12-10T00:00:00Z' } },
    });
    await expect(resolveTelegramRecipient('p')).resolves.toEqual({
      chatId: '12345',
      linkedAt: '2026-12-10T00:00:00Z',
    });
  });

  it('has no recipient for an unowned profile or an unlinked owner', async () => {
    tables({ candidate_profiles: { data: { user_id: null } } });
    await expect(resolveTelegramRecipient('p')).resolves.toBeNull();
    expect(db.from).not.toHaveBeenCalledWith('telegram_links');
    tables({ candidate_profiles: { data: { user_id: 'o' } }, telegram_links: { data: null } });
    await expect(resolveTelegramRecipient('p')).resolves.toBeNull();
    tables({ candidate_profiles: { data: null } });
    await expect(resolveTelegramRecipient('p')).resolves.toBeNull();
  });

  it('fails controlled when the lookup fails', async () => {
    tables({ candidate_profiles: { data: null, error: { message: 'x' } } });
    await expect(resolveTelegramRecipient('p')).rejects.toBeInstanceOf(TelegramLinkDataError);
  });

  it('reads the chat linked by an account', async () => {
    tables({ telegram_links: { data: { chat_id: 9 } } });
    await expect(getLinkedTelegramChatId('u')).resolves.toBe('9');
    tables({ telegram_links: { data: null } });
    await expect(getLinkedTelegramChatId('u')).resolves.toBeNull();
  });
});
