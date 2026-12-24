import { createHash } from 'node:crypto';

import { isSectionTitle } from '@/features/resume/text/sections';

/**
 * Deterministic structure of a base résumé, used as the only source of facts for the kit.
 *
 * - Lines before the first `# ` heading form the header (name, contact). They are rendered
 *   verbatim and never sent to the model.
 * - Without any `# ` heading, lines that are only a usual section name ("Experiência") act as
 *   headings. With neither, the lines up to the last contact detail near the top are the header.
 * - Each heading opens a section. Inside a section, a block is a run of plain lines (role,
 *   company, dates) followed by its `- ` items. A blank line or a plain line after items starts
 *   a new block.
 * - Every plain line and item is a unit with a stable id. Items never leave their block, so a
 *   result or a number stays attached to the experience it came from.
 */
export type ResumeUnit = {
  id: string;
  kind: 'line' | 'item';
  text: string;
  blockId: string;
  sectionId: string;
};
export type ResumeBlockNode = { id: string; lines: ResumeUnit[]; items: ResumeUnit[] };
export type ResumeSection = { id: string; heading: string | null; blocks: ResumeBlockNode[] };
export type ResumeStructure = {
  header: string[];
  sections: ResumeSection[];
  units: Map<string, ResumeUnit>;
  blocks: Map<string, ResumeBlockNode & { sectionId: string }>;
};

const HEADING = /^#{1,3}\s+(.+)$/;
const ITEM = /^[-•*]\s+(.+)$/;

const CONTACT =
  /\S+@\S+\.\S+|https?:\/\/|www\.|linkedin\.com|github\.com|\(?\d{2}\)?\s?9?\d{4}[-\s]?\d{4}/i;
const HEADER_SCAN_LINES = 8;

/** How many leading lines hold the name and contact details of a résumé without any heading. */
function contactHeaderLength(lines: string[]) {
  let last = -1;
  lines.slice(0, HEADER_SCAN_LINES).forEach((line, index) => {
    if (CONTACT.test(line)) last = index;
  });
  return last + 1;
}

export function parseResumeStructure(content: string): ResumeStructure {
  const lines = content.replace(/\r\n?/g, '\n').split('\n');
  const marked = lines.some((line) => HEADING.test(line.trim()));
  const headingOf = (line: string) =>
    HEADING.exec(line)?.[1].trim() ??
    (!marked && isSectionTitle(line) ? line.replace(/\s*:$/, '') : null);
  const hasHeading = lines.some((line) => headingOf(line.trim()) !== null);
  const contactLines = hasHeading ? 0 : contactHeaderLength(lines);
  const header: string[] = [];
  const sections: ResumeSection[] = [];
  const units = new Map<string, ResumeUnit>();
  const blocks = new Map<string, ResumeBlockNode & { sectionId: string }>();
  let section: ResumeSection | null = hasHeading ? null : { id: 'S1', heading: null, blocks: [] };
  if (section) sections.push(section);
  let block: ResumeBlockNode | null = null;
  let unitCount = 0;

  const openBlock = (current: ResumeSection) => {
    block = { id: `B${blocks.size + 1}`, lines: [], items: [] };
    current.blocks.push(block);
    blocks.set(block.id, { ...block, sectionId: current.id });
    return block;
  };
  const addUnit = (current: ResumeSection, kind: ResumeUnit['kind'], text: string) => {
    let target = block as ResumeBlockNode | null;
    if (!target || (kind === 'line' && target.items.length > 0)) target = openBlock(current);
    const unit: ResumeUnit = {
      id: `U${++unitCount}`,
      kind,
      text,
      blockId: target.id,
      sectionId: current.id,
    };
    (kind === 'line' ? target.lines : target.items).push(unit);
    blocks.set(target.id, { ...target, sectionId: current.id });
    units.set(unit.id, unit);
  };

  for (const [index, raw] of lines.entries()) {
    const line = raw.trim();
    if (!line) {
      block = null;
      continue;
    }
    if (index < contactLines) {
      header.push(line);
      continue;
    }
    const heading = headingOf(line);
    if (heading !== null) {
      section = { id: `S${sections.length + 1}`, heading, blocks: [] };
      sections.push(section);
      block = null;
      continue;
    }
    if (!section) {
      header.push(line);
      continue;
    }
    const item = ITEM.exec(line);
    addUnit(section, item ? 'item' : 'line', item ? item[1].trim() : line);
  }
  return { header, sections: sections.filter((s) => s.blocks.length || s.heading), units, blocks };
}

/** Identifies the exact résumé text a kit was generated from. */
export function resumeFingerprint(content: string) {
  return createHash('sha256').update(content, 'utf8').digest('hex');
}

/** Résumé markup (`# `, `- `) from the header and an ordered selection of sections and blocks. */
export function renderResumeMarkup(
  header: string[],
  sections: { heading: string | null; blocks: { lines: string[]; items: string[] }[] }[],
) {
  const parts: string[] = [];
  if (header.length) parts.push(header.join('\n'));
  for (const section of sections) {
    const body = section.blocks
      .map((block) => [...block.lines, ...block.items.map((item) => `- ${item}`)].join('\n'))
      .filter(Boolean)
      .join('\n\n');
    parts.push([section.heading ? `# ${section.heading}` : null, body].filter(Boolean).join('\n'));
  }
  return parts.filter(Boolean).join('\n\n');
}
