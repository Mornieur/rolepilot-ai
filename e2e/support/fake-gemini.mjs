// Local stand-in for the Gemini generateContent endpoint, used only by the E2E web server
// (GEMINI_BASE_URL is accepted for loopback hosts outside production). It answers with
// identifiers taken from the request, like the real contract, and never reaches the network.
//   job title containing "[falha]"   -> HTTP 503
//   job title containing "[invenção]" -> only invented ids and free text (must be rejected)
//   job title containing "[códigos trocados]" -> a valid answer mixed with wrong ids and free text
// A request without a résumé is the manual job analysis (Avaliar vagas): it gets a fixed,
// schema-valid analysis that echoes the deterministic score, as the contract requires.
import { createServer } from 'node:http';

/** The real API answers 400 to a response schema with long array limits. */
function hasLongArrayLimit(node) {
  if (!node || typeof node !== 'object') return false;
  return node.maxItems > 20 || Object.values(node).some(hasLongArrayLimit);
}

const port = Number(process.env.FAKE_GEMINI_PORT ?? 3199);
let calls = 0;

function selection(request) {
  const sections = request.resume.sections;
  const units = sections.flatMap((s) => s.blocks.flatMap((b) => [...b.lines, ...b.items]));
  const firstItem = sections.flatMap((s) => s.blocks.flatMap((b) => b.items))[0] ?? units[0];
  const sentence = request.job.description.split(/[.\n]/)[0].trim().slice(0, 150);
  return {
    requirements: sentence.length >= 3 ? [{ quote: sentence, evidence: [firstItem.id] }] : [],
    // Most relevant last in the base résumé, first here: reverse blocks and items.
    sections: sections.map((s) => ({
      section: s.id,
      blocks: [...s.blocks]
        .reverse()
        .map((b) => ({ block: b.id, items: [...b.items].reverse().map((i) => i.id) })),
    })),
    answers: request.questions.map((q) => ({ question: q.id, evidence: [firstItem.id] })),
  };
}

/** What the real model does with a résumé that has few bullets: lines, and other blocks' ids, as items. */
function withWrongIds(request) {
  const answer = selection(request);
  const lines = request.resume.sections.flatMap((s) => s.blocks.flatMap((b) => b.lines));
  for (const section of answer.sections)
    for (const block of section.blocks) block.items.push('U999', ...lines.map((line) => line.id));
  answer.requirements[0].evidence.push('U999');
  return { ...answer, summary: 'Certificada AWS.' };
}

function analysis(request) {
  return {
    recommendation: 'apply',
    confidence: 'medium',
    summary: `Análise simulada para ${request.job.title}.`,
    strengths: [{ title: 'Stack', evidence: 'O anúncio cita tecnologias do perfil.' }],
    gaps: [],
    risks: [],
    interviewFocus: ['Projetos recentes'],
    deterministicAssessment: { score: request.deterministicAssessment.score, eligible: true },
  };
}

createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') return res.end('ok');
  if (req.method === 'GET' && req.url === '/calls') return res.end(String(calls));
  if (req.method === 'POST' && req.url === '/calls/reset') {
    calls = 0;
    return res.end('0');
  }
  if (req.method !== 'POST' || !req.url?.includes(':generateContent')) {
    res.statusCode = 404;
    return res.end();
  }
  let body = '';
  req.on('data', (chunk) => (body += chunk));
  req.on('end', () => {
    calls += 1;
    const payload = JSON.parse(body);
    const request = JSON.parse(payload.contents[0].parts[0].text);
    res.setHeader('content-type', 'application/json');
    if (hasLongArrayLimit(payload.generationConfig?.responseJsonSchema)) {
      res.statusCode = 400;
      return res.end(
        JSON.stringify({ error: { code: 400, message: 'schema', status: 'INVALID_ARGUMENT' } }),
      );
    }
    if (request.job.title.includes('[falha]')) {
      res.statusCode = 503;
      return res.end(
        JSON.stringify({ error: { code: 503, message: 'unavailable', status: 'UNAVAILABLE' } }),
      );
    }
    const output = !request.resume
      ? analysis(request)
      : request.job.title.includes('[invenção]')
        ? {
            requirements: [{ quote: 'React', evidence: ['U999'] }],
            sections: [{ section: 'S99', blocks: [] }],
            answers: [],
            summary: 'Certificada AWS.',
          }
        : request.job.title.includes('[códigos trocados]')
          ? withWrongIds(request)
          : selection(request);
    res.end(
      JSON.stringify({
        candidates: [
          {
            content: { role: 'model', parts: [{ text: JSON.stringify(output) }] },
            finishReason: 'STOP',
          },
        ],
        usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 50, totalTokenCount: 150 },
      }),
    );
  });
}).listen(port, '127.0.0.1');
