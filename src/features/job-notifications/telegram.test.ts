import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
import { TelegramDeliveryError, sendTelegramMessage } from './telegram';

describe('Telegram adapter', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    process.env.TELEGRAM_BOT_TOKEN = 'test-token';
    delete process.env.TELEGRAM_API_BASE_URL;
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    delete process.env.TELEGRAM_API_BASE_URL;
  });
  it('sends the configured chat id to the Bot API without leaking the token in assertions', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 200 }));
    await sendTelegramMessage({ chatId: '123', text: 'Olá <b>não é HTML</b>' });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toMatch(/^https:\/\/api\.telegram\.org\/bot.+\/sendMessage$/);
    expect(String(url)).toMatch(/sendMessage$/);
    expect(JSON.parse(options.body)).toEqual({
      chat_id: '123',
      text: 'Olá <b>não é HTML</b>',
      disable_web_page_preview: true,
    });
  });
  it.each([
    [401, 'unauthorized'],
    [403, 'unauthorized'],
    [429, 'rate_limit'],
    [400, 'bad_request'],
    [500, 'telegram_unavailable'],
  ] as const)('classifies HTTP %i safely', async (status, classification) => {
    fetchMock.mockResolvedValue(new Response('', { status }));
    await expect(sendTelegramMessage({ chatId: '123', text: 'x' })).rejects.toMatchObject({
      classification,
    } satisfies Partial<TelegramDeliveryError>);
  });
  it('classifies network errors without provider response bodies', async () => {
    fetchMock.mockRejectedValue(new Error('network details'));
    await expect(sendTelegramMessage({ chatId: '123', text: 'x' })).rejects.toMatchObject({
      classification: 'telegram_unavailable',
    });
  });
  it('classifies an aborted request as a timeout', async () => {
    fetchMock.mockRejectedValue(new DOMException('aborted', 'AbortError'));
    await expect(sendTelegramMessage({ chatId: '123', text: 'x' })).rejects.toMatchObject({
      classification: 'timeout',
    });
  });
  it('fails safely when configuration is missing', async () => {
    delete process.env.TELEGRAM_BOT_TOKEN;
    await expect(sendTelegramMessage({ chatId: '123', text: 'x' })).rejects.toMatchObject({
      classification: 'configuration',
    });
  });
  it('honors TELEGRAM_API_BASE_URL only for a loopback host outside production', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 200 }));
    process.env.TELEGRAM_API_BASE_URL = 'http://127.0.0.1:4555';
    await sendTelegramMessage({ chatId: '1', text: 'x' });
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/^http:\/\/127\.0\.0\.1:4555\/bot/);
    process.env.TELEGRAM_API_BASE_URL = 'https://evil.example';
    await sendTelegramMessage({ chatId: '1', text: 'x' });
    expect(String(fetchMock.mock.calls[1][0])).toMatch(/^https:\/\/api\.telegram\.org\/bot/);
    process.env.TELEGRAM_API_BASE_URL = 'http://127.0.0.1:4555';
    vi.stubEnv('NODE_ENV', 'production');
    await sendTelegramMessage({ chatId: '1', text: 'x' });
    expect(String(fetchMock.mock.calls[2][0])).toMatch(/^https:\/\/api\.telegram\.org\/bot/);
  });
});
