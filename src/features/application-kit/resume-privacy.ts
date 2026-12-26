import type { ResumeStructure } from '@/features/application-kit/resume-structure';
import { isSectionTitle } from '@/features/resume/text/sections';

/**
 * Withholds the person's name and contact details from the résumé text sent to the model.
 *
 * The structure already keeps the header out. This covers what stays inside the sections: a
 * résumé that opens with `# Name`, one without headings, or a name far from the contact details.
 * The model answers only with ids, and the kit is built from the original text, so a line withheld
 * by mistake never changes or disappears from the generated résumé.
 */
export const NAME_WITHHELD = '[nome omitido]';
export const CONTACT_WITHHELD = '[contato omitido]';

/** Documents, address and personal data have no use in ranking a résumé for a job. */
const PERSONAL_LINE =
  /^(?:(?:cpf|rg|cnh|identidade|passaporte|endere[cç]o|resid[eê]ncia|cep|(?:data de )?nascimento|idade|estado civil|filia[cç][aã]o|address|date of birth|birth ?date|marital status)\s*(?::|n[º°.]|(?=\d))|nascid[oa] em (?=\d)).*$/iu;
const STREET =
  /(?<!\p{L})(?:[Rr]ua|RUA|[Aa]venida|AVENIDA|[Aa]v\.|[Tt]ravessa|[Aa]lameda|[Rr]odovia)\s+(?:d[aeo]s?\s+)?\p{Lu}[^|;\n]*?,\s*(?:[Nn][º°.]?\s*)?\d+[^|;\n]*/u;
const CONTACTS = [
  STREET,
  /(?<!\d)\d{3}\.?\d{3}\.?\d{3}-\d{2}(?!\d)/g,
  /(?<!\d)\d{5}-\d{3}(?!\d)/g,
  // Dots alone are thousands ("+1.000.000"), not a phone.
  /\+\d{1,3}(?=[\d().]*[\s-]+[\d(])[\d\s().-]{6,}\d/g,
  /[^\s@<>()|,;]+@[^\s@<>()|,;]+\.[^\s@<>()|,;]+/g,
  /(?:https?:\/\/|www\.)[^\s|,;)]+/gi,
  /(?:[a-z]{2,3}\.)?(?:linkedin|github)\.com[^\s|,;)]*/gi,
  /(?<!\d)(?:\+?55[\s-]?)?\(?\d{2}\)?[\s.-]?9?\d{4}[\s.-]?\d{4}(?!\d)/g,
];
const TOP_LINES = 8;
const NAME = /^\p{L}[\p{L}'’.-]*(?: \p{L}[\p{L}'’.-]*){1,5}$/u;
const PARTICLE = /^(?:d[aeo]s?|del|di|du|e|la|van|von|y)$/i;
/** Words of a role, a course or a document title, which share the shape of a name. */
const NOT_A_NAME =
  /(?<!\p{L})(?:curr[ií]culo|curriculum|vitae|resume|engenh\w*|engineer\w*|desenvolved\w*|developer|program\w*|analista|analyst|arquitet\w*|architect\w*|design\w*|gerente|manager|l[ií]der|lead|s[eê]nior|pleno|j[uú]nior|est[aá]gi\w*|intern|consult\w*|especialista|specialist|product|produto|software|front-?end|back-?end|full-?stack|mobile|web|data|dados|devops|react|native|ci[eê]ncias?|science|sistemas|computa\w*|universidade|university|faculdade)(?!\p{L})/iu;

function looksLikeName(text: string) {
  if (!NAME.test(text) || NOT_A_NAME.test(text) || isSectionTitle(text)) return false;
  return text.split(' ').every((word) => PARTICLE.test(word) || /^\p{Lu}/u.test(word));
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Finds a name in any case, with or without its middle names and particles ("de", "da"). */
function namePattern(name: string) {
  const words = name.split(/\s+/).filter((word, index) => index === 0 || !PARTICLE.test(word));
  const [first, ...rest] = words.map(escape);
  const last = rest.pop();
  const middle = rest.map((word) => `(?:\\s+${word})?`);
  const particle = '(?:\\s+(?:d[aeo]s?|del|di|du|e))?';
  const body = last ? [first, ...middle, `\\s+${last}`].join(particle) : first;
  return new RegExp(`(?<!\\p{L})${body}(?!\\p{L})`, 'giu');
}

/** Returns the function that prepares each résumé text for the model. */
export function resumeRedactor(structure: ResumeStructure, displayName?: string | null) {
  const sent = structure.sections.flatMap((section) => [
    ...(section.heading ? [section.heading] : []),
    ...section.blocks.flatMap((block) => block.lines.map((line) => line.text)),
  ]);
  const names = structure.header.filter(looksLikeName).slice(0, 1);
  const withheld = new Set<string>();
  if (!names.length) {
    // The name is not in the header, so any line near the top with its shape is withheld.
    const top = sent.slice(0, TOP_LINES).filter(looksLikeName);
    top.forEach((line) => withheld.add(line));
    names.push(...top.slice(0, 1));
  }
  // The account's own name finds the full name anywhere, such as after a sidebar column.
  const account = displayName?.trim().replace(/\s+/g, ' ');
  if (account && account.length > 2) {
    const first = namePattern(account.split(' ')[0]);
    names.push(...sent.filter((line) => looksLikeName(line) && line.search(first) >= 0));
    if (account.includes(' ')) names.push(account);
  }
  const patterns = [...new Set(names)].sort((a, b) => b.length - a.length).map(namePattern);

  return (text: string) => {
    if (withheld.has(text)) return NAME_WITHHELD;
    if (PERSONAL_LINE.test(text)) return CONTACT_WITHHELD;
    const named = patterns.reduce((current, name) => current.replace(name, NAME_WITHHELD), text);
    return CONTACTS.reduce((current, contact) => current.replace(contact, CONTACT_WITHHELD), named);
  };
}
