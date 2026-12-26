import { BULLET_LINE, cleanCharacters } from '../text/characters';
import { DATES_ONLY } from '../text/dates';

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

export type ResumeNode =
  | ResumeBlock
  /** A job, course or project followed by its items. */
  | { kind: 'entry'; title: string; dates: string | null; lines: string[] }
  /** "Frontend: React, TypeScript": the label helps to scan the skills. */
  | { kind: 'labelled'; label: string; text: string };

const MAX_NAME = 60;
const MAX_HEADER_LINES = 6;
const MAX_ENTRY_LINES = 5;
const MAX_ENTRY_TITLE = 120;
const LABELLED = /^([^:]{2,40}): (.*(?:, | • | · ).*)$/;

/** What each part of the résumé is, so the page can show name, jobs and dates at a glance. */
export function layoutResume(content: string): {
  name: string | null;
  contact: string[];
  nodes: ResumeNode[];
} {
  const blocks = parseResumeBlocks(content);
  // Only the lines above the first title are known to be the name and the contact details.
  const top = blocks.slice(
    0,
    blocks.findIndex((block) => block.kind === 'heading'),
  );
  const [name = '', ...contact] = top.flatMap((block) => block.text.split('\n'));
  const hasHeader =
    Boolean(name) &&
    name.length <= MAX_NAME &&
    contact.length < MAX_HEADER_LINES &&
    top.every((block) => block.kind === 'paragraph');
  const nodes: ResumeNode[] = [];
  const body = hasHeader ? blocks.slice(top.length) : blocks;
  body.forEach((block, index) => {
    if (block.kind !== 'paragraph') {
      nodes.push(block);
      return;
    }
    const lines = block.text.split('\n');
    const [title, ...rest] = lines;
    // A sentence or a list of skills before the items is text, not the title of a job.
    const isTitle =
      title.length <= MAX_ENTRY_TITLE && !/[.:;]$/.test(title) && !LABELLED.test(title);
    if (body[index + 1]?.kind === 'bullet' && lines.length <= MAX_ENTRY_LINES && isTitle) {
      const dates = rest.findIndex((line) => DATES_ONLY.test(line));
      nodes.push({
        kind: 'entry',
        title,
        dates: rest[dates] ?? null,
        lines: rest.filter((_, position) => position !== dates),
      });
      return;
    }
    let plain: string[] = [];
    const flush = () => {
      if (plain.length) nodes.push({ kind: 'paragraph', text: plain.join('\n') });
      plain = [];
    };
    for (const line of lines) {
      const labelled = LABELLED.exec(line);
      if (!labelled) plain.push(line);
      else {
        flush();
        nodes.push({ kind: 'labelled', label: labelled[1], text: labelled[2] });
      }
    }
    flush();
  });
  return { name: hasHeader ? name : null, contact: hasHeader ? contact : [], nodes };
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
