/**
 * Characters that look like nothing but survive copy, paste and PDF extraction: control and format
 * characters (zero-width spaces, soft hyphens, direction marks), variation selectors, private-use
 * glyphs from icon fonts and the replacement mark. The PDF font cannot print them, so an exported
 * résumé used to show "?" in their place.
 */
const LINE_SEPARATORS = /\r\n?|[\u000B\u000C\u0085\u2028\u2029]/g;
const INVISIBLE = /[\p{Cc}\p{Cf}\p{Cs}\p{Cn}\uFE00-\uFE0F]/gu;
const UNREADABLE = /[\p{Co}\uFFFD]/gu;
const LATIN_LIGATURES = /[\uFB00-\uFB06]/g;

export function countUnreadableCharacters(text: string) {
  return text.match(UNREADABLE)?.length ?? 0;
}

/** Keeps every visible character and every line break; removes only what cannot be read. */
export function cleanCharacters(text: string) {
  return text
    .replace(LINE_SEPARATORS, '\n')
    .replace(LATIN_LIGATURES, (char) => char.normalize('NFKC'))
    .replace(/[^\n\t]/gu, (char) => (/[\p{Zs}]/u.test(char) ? ' ' : char))
    .replace(INVISIBLE, (char) => (char === '\n' || char === '\t' ? char : ''))
    .replace(UNREADABLE, '')
    .normalize('NFC');
}

/** Bullet glyphs used by word processors, including Symbol/Wingdings private-use codes. */
const BULLET_GLYPHS = '•◦▪▫●○■□‣⁃∙·➢➤►▶▸❖✓✔✦★\uF0B7\uF0A7\uF0D8\uF076\uF0FC\uF02D';
export const BULLET_LINE = new RegExp(`^(?:[${BULLET_GLYPHS}]\\s*|[-–—*]\\s+)(?=\\S)`, 'u');
export const BULLET_ONLY = new RegExp(`^[${BULLET_GLYPHS}]$`, 'u');
