export type ResumeBlock =
  | { kind: 'heading'; text: string }
  | { kind: 'bullet'; text: string }
  | { kind: 'paragraph'; text: string };

/**
 * Splits the confirmed résumé text into printable blocks: `# Título` lines become headings,
 * `- ` or `• ` lines become bullets, and other consecutive lines form a paragraph.
 */
export function parseResumeBlocks(content: string): ResumeBlock[] {
  const blocks: ResumeBlock[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length) blocks.push({ kind: 'paragraph', text: paragraph.join(' ') });
    paragraph = [];
  };
  for (const raw of content.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    const heading = /^#{1,3}\s+(.+)$/.exec(line);
    const bullet = /^[-•*]\s+(.+)$/.exec(line);
    if (heading) {
      flush();
      blocks.push({ kind: 'heading', text: heading[1] });
    } else if (bullet) {
      flush();
      blocks.push({ kind: 'bullet', text: bullet[1] });
    } else paragraph.push(line);
  }
  flush();
  return blocks;
}

// The built-in PDF fonts (Helvetica) use WinAnsi encoding: every Portuguese letter is covered,
// but symbols outside it would print as garbage. Common ones are mapped; the rest become "?".
const replacements: Record<string, string> = {
  '→': '->',
  '←': '<-',
  '✓': 'v',
  '✔': 'v',
  '★': '*',
  '−': '-',
  '‐': '-',
  '‑': '-',
};
const winAnsiExtras = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
export function toWinAnsi(text: string) {
  return Array.from(text, (char) => {
    if (replacements[char]) return replacements[char];
    const code = char.codePointAt(0)!;
    if (char === '\n' || char === '\t') return char;
    if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff)) return char;
    return winAnsiExtras.has(char) ? char : '?';
  }).join('');
}
