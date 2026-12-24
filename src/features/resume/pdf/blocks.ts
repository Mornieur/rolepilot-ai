import { BULLET_LINE, cleanCharacters } from '../text/characters';

export type ResumeBlock =
  | { kind: 'heading'; text: string }
  | { kind: 'bullet'; text: string }
  | { kind: 'paragraph'; text: string };

/**
 * Splits the confirmed résumé text into printable blocks: `# Título` lines become headings,
 * lines starting with a bullet become items, and other consecutive lines form one paragraph that
 * keeps its line breaks (role, company and dates stay on their own lines, as in the editor).
 */
export function parseResumeBlocks(content: string): ResumeBlock[] {
  const blocks: ResumeBlock[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length) blocks.push({ kind: 'paragraph', text: paragraph.join('\n') });
    paragraph = [];
  };
  for (const raw of content.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    const heading = /^#{1,3}\s+(.+)$/.exec(line);
    if (heading) {
      flush();
      blocks.push({ kind: 'heading', text: heading[1] });
    } else if (BULLET_LINE.test(line)) {
      flush();
      blocks.push({ kind: 'bullet', text: line.replace(BULLET_LINE, '') });
    } else paragraph.push(line);
  }
  flush();
  return blocks;
}

// The built-in PDF fonts (Helvetica) use WinAnsi encoding: every Portuguese letter is covered.
// Other characters are replaced by an equivalent; what has none is left out and reported by
// `unsupportedCharacters`, never printed as "?".
const replacements: Record<string, string> = {
  '→': '->',
  '←': '<-',
  '⇒': '=>',
  '✓': 'v',
  '✔': 'v',
  '★': '*',
  '−': '-',
  '‐': '-',
  '‑': '-',
  '‒': '–',
  '―': '—',
  '≥': '>=',
  '≤': '<=',
  '≈': '~',
  '●': '•',
  '▪': '•',
  '■': '•',
  '◦': '•',
  '∙': '•',
  '‣': '•',
  ł: 'l',
  Ł: 'L',
  đ: 'd',
  Đ: 'D',
  ı: 'i',
};
const winAnsiExtras = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
const printable = (char: string) => {
  const code = char.codePointAt(0)!;
  return (
    char === '\n' ||
    char === '\t' ||
    (code >= 0x20 && code <= 0x7e) ||
    (code >= 0xa0 && code <= 0xff) ||
    winAnsiExtras.has(char)
  );
};
/** The printable form of one character, or null when the font has nothing for it. */
function encode(char: string): string | null {
  if (printable(char)) return char;
  if (replacements[char]) return replacements[char];
  // Styled letters (𝗥𝗲𝗮𝗰𝘁) and letters with marks outside Latin-1 (ő) keep their base letter.
  const base = char.normalize('NFKD').replace(/\p{M}/gu, '');
  return base && Array.from(base).every(printable) ? base : null;
}

export function toWinAnsi(text: string) {
  return Array.from(cleanCharacters(text), (char) => encode(char) ?? '').join('');
}

/** Visible characters the PDF leaves out, without repetition, so the person can be told. */
export function unsupportedCharacters(text: string) {
  return [...new Set(Array.from(cleanCharacters(text)).filter((char) => encode(char) === null))];
}
