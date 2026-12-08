// Local stand-in for the Telegram Bot API, used only by the E2E web server (TELEGRAM_API_BASE_URL
// is accepted for loopback hosts outside production). It records sendMessage calls and never
// reaches the network.
//   GET  /health            -> ok
//   GET  /calls             -> [{ chatId, text }] since the last reset
//   POST /reset             -> clears the recorded calls
//   POST /bot<token>/sendMessage -> { ok: true }; chat id "-1" answers 403 (bot blocked)
import { createServer } from 'node:http';

const port = Number(process.env.FAKE_TELEGRAM_PORT ?? 3198);
let calls = [];

createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') return res.end('ok');
  if (req.method === 'GET' && req.url === '/calls') {
    res.setHeader('content-type', 'application/json');
    return res.end(JSON.stringify(calls));
  }
  if (req.method === 'POST' && req.url === '/reset') {
    calls = [];
    return res.end('ok');
  }
  if (req.method === 'POST' && /^\/bot[^/]+\/sendMessage$/.test(req.url ?? '')) {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      const payload = JSON.parse(body || '{}');
      const chatId = String(payload.chat_id);
      calls.push({ chatId, text: String(payload.text ?? '') });
      res.setHeader('content-type', 'application/json');
      if (chatId === '-1') {
        res.statusCode = 403;
        return res.end(JSON.stringify({ ok: false, error_code: 403 }));
      }
      res.end(JSON.stringify({ ok: true, result: { message_id: calls.length } }));
    });
    return;
  }
  res.statusCode = 404;
  res.end();
}).listen(port, '127.0.0.1');
