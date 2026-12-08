import {
  handleTelegramUpdate,
  isValidWebhookSecret,
} from '@/features/telegram-link/server/webhook';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Telegram repeats an update on any non-2xx answer: garbage gets 200 (nothing to retry), a database
// failure gets 500 (the retry is safe because update ids are deduplicated). Nothing is logged: the
// body carries link codes and chat ids.
export async function POST(request: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret) return new Response(null, { status: 503 });
  if (!isValidWebhookSecret(request.headers.get('x-telegram-bot-api-secret-token'), secret))
    return new Response(null, { status: 401 });

  let result;
  try {
    result = await handleTelegramUpdate(await request.text());
  } catch {
    return new Response(null, { status: 500 });
  }
  if (result.kind === 'error') return new Response(null, { status: 500 });
  if (result.kind === 'ignore') return new Response(null, { status: 200 });
  return Response.json({ method: 'sendMessage', chat_id: result.chatId, text: result.text });
}
