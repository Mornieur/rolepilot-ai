const entities: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&nbsp;': ' ',
  '&zwj;': '',
  '&ndash;': '–',
  '&mdash;': '—',
  '&bull;': '•',
  '&middot;': '·',
  '&hellip;': '…',
  '&lsquo;': '‘',
  '&rsquo;': '’',
  '&ldquo;': '“',
  '&rdquo;': '”',
  '&ordf;': 'ª',
  '&ordm;': 'º',
};
/** `&ecirc;` is the letter plus the name of its accent. */
const accents: Record<string, string> = {
  acute: '\u0301',
  grave: '\u0300',
  circ: '\u0302',
  tilde: '\u0303',
  uml: '\u0308',
  cedil: '\u0327',
};
const MAX_PASSES = 3;

function decodeEntity(entity: string) {
  const named = entities[entity.toLowerCase()];
  if (named !== undefined) return named;
  const accented = entity.match(/^&([a-z])(acute|grave|circ|tilde|uml|cedil);$/i);
  if (accented) return `${accented[1]}${accents[accented[2].toLowerCase()]}`.normalize('NFC');
  const numeric = entity.match(/^&#(x[\da-f]+|\d+);$/i);
  if (!numeric) return entity;
  const value = numeric[1].toLowerCase().startsWith('x')
    ? Number.parseInt(numeric[1].slice(1), 16)
    : Number.parseInt(numeric[1], 10);
  // Outside Unicode, fromCodePoint throws, and one posting would stop the company's collection.
  return Number.isNaN(value) || value > 0x10ffff ? entity : String.fromCodePoint(value);
}

function cleanOnce(content: string) {
  return content
    .replace(/<\/?(?:br|p|div|li|h[1-6])\b[^>]*>/gi, '\n')
    .replace(/<(?:\/?[a-z]|!)[^>]*>/gi, '')
    .replace(/&(?:[a-z]+|#x[\da-f]+|#\d+);/gi, decodeEntity)
    .replace(/[\t \r\u00a0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n\s*\n\s*/g, '\n\n')
    .trim();
}

/**
 * Readable text of a posting. Greenhouse sends the HTML with its own tags escaped, so one pass only
 * reveals the tags: it repeats until nothing changes, which also makes cleaning a clean text safe.
 */
export function greenhouseHtmlToText(content: string | null | undefined) {
  if (!content) return null;
  let text = content;
  for (let pass = 0; pass < MAX_PASSES; pass += 1) {
    const cleaned = cleanOnce(text);
    if (cleaned === text) break;
    text = cleaned;
  }
  return text || null;
}

export function shortenPreview(text: string | null, maximum = 360) {
  if (!text || text.length <= maximum) return text;
  return `${text.slice(0, maximum).trimEnd()}…`;
}
