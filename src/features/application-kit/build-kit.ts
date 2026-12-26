import type { KitQuestion } from '@/features/application-kit/questions';
import {
  renderResumeMarkup,
  type ResumeStructure,
  type ResumeUnit,
} from '@/features/application-kit/resume-structure';
import type { ApplicationKit, KitSelection } from '@/features/application-kit/schema';

export const KIT_LETTER_MAX_MATCHES = 3;
/** "2024", "05/22" or "jan/22". */
const DATED = /\b(?:19|20)\d{2}\b|(?<![\p{L}\d/])(?:0[1-9]|1[0-2]|\p{L}{3})\/\d{2}(?![\d/])/u;

/** The model referenced something that does not exist or broke a structural rule. */
export class KitSelectionError extends Error {
  constructor(readonly reason: string) {
    super(`Invalid kit selection: ${reason}`);
  }
}

export type KitJob = { title: string; company: string | null; description: string };

const foldChar = (char: string) =>
  char
    .replace(/[“”«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .toLocaleLowerCase('pt-BR');

/**
 * Normalizes for literal comparison (case, typographic quotes, runs of whitespace) and keeps, for
 * each normalized character, the index of the original character it came from.
 */
function normalizeWithMap(text: string) {
  let normalized = '';
  const origin: number[] = [];
  let pendingSpace = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (/\s/.test(char)) {
      pendingSpace = normalized.length > 0;
      continue;
    }
    if (pendingSpace) {
      normalized += ' ';
      origin.push(index - 1);
      pendingSpace = false;
    }
    for (const folded of foldChar(char)) {
      normalized += folded;
      origin.push(index);
    }
  }
  return { normalized, origin };
}

export function normalizeForQuote(text: string) {
  return normalizeWithMap(text.normalize('NFC')).normalized;
}

/**
 * Finds the model's quote in the job description and returns the description's own text for it,
 * so what is shown is always the job's wording, never the model's.
 */
export function findQuoteInJob(description: string, quote: string): string | null {
  const source = description.normalize('NFC');
  const { normalized, origin } = normalizeWithMap(source);
  const needle = normalizeForQuote(quote);
  const start = needle ? normalized.indexOf(needle) : -1;
  if (start < 0) return null;
  const end = start + needle.length - 1;
  return source.slice(origin[start], origin[end] + 1).replace(/\s+/g, ' ');
}

function assertUnique(ids: string[], reason: string) {
  if (new Set(ids).size !== ids.length) throw new KitSelectionError(reason);
}

/**
 * Validates every identifier the model returned against the résumé structure and renders the
 * kit. Shown text is only: résumé lines and items copied verbatim, quotes found literally in
 * the job description, job title and company from the database, and fixed pt-BR templates.
 */
export function buildApplicationKit(input: {
  structure: ResumeStructure;
  questions: KitQuestion[];
  job: KitJob;
  selection: KitSelection;
}): ApplicationKit {
  const { structure, questions, job, selection } = input;
  const unit = (id: string): ResumeUnit => {
    const found = structure.units.get(id);
    if (!found) throw new KitSelectionError('unknown_unit');
    return found;
  };

  // Tailored résumé: sections and blocks may be reordered; items only within their own block.
  assertUnique(
    selection.sections.map((s) => s.section),
    'duplicate_section',
  );
  const sectionOrder: string[] = [];
  const blockChoices = new Map<string, { blockOrder: string[]; items: Map<string, string[]> }>();
  for (const chosen of selection.sections) {
    if (!structure.sections.some((s) => s.id === chosen.section))
      throw new KitSelectionError('unknown_section');
    assertUnique(
      chosen.blocks.map((b) => b.block),
      'duplicate_block',
    );
    const items = new Map<string, string[]>();
    for (const block of chosen.blocks) {
      const node = structure.blocks.get(block.block);
      if (!node) throw new KitSelectionError('unknown_block');
      if (node.sectionId !== chosen.section) throw new KitSelectionError('block_moved');
      assertUnique(block.items, 'duplicate_item');
      for (const id of block.items) {
        const found = unit(id);
        if (found.kind !== 'item') throw new KitSelectionError('not_an_item');
        if (found.blockId !== block.block) throw new KitSelectionError('item_moved');
      }
      items.set(block.block, block.items);
    }
    sectionOrder.push(chosen.section);
    blockChoices.set(chosen.section, { blockOrder: chosen.blocks.map((b) => b.block), items });
  }
  const orderedSections = [
    ...sectionOrder.map((id) => structure.sections.find((s) => s.id === id)!),
    ...structure.sections.filter((s) => !sectionOrder.includes(s.id)),
  ];
  const tailoredResume = renderResumeMarkup(
    structure.header,
    orderedSections.map((section) => {
      const choice = blockChoices.get(section.id);
      // Jobs and courses stay in the order the person dated them, as recruiters expect; and in text
      // copied from a PDF a block may be the end of the previous one.
      const fixed =
        structure.wrapped ||
        section.blocks.some((block) => block.lines.some((line) => DATED.test(line.text)));
      const order = fixed ? [] : (choice?.blockOrder ?? []);
      const blocks = [
        ...order.map((id) => section.blocks.find((b) => b.id === id)!),
        ...section.blocks.filter((b) => !order.includes(b.id)),
      ];
      return {
        heading: section.heading,
        blocks: blocks.map((block) => {
          const picked = choice?.items.get(block.id);
          // An empty or missing selection keeps every item: a block is never emptied.
          const items = picked?.length ? picked.map((id) => unit(id)) : block.items;
          return { lines: block.lines.map((l) => l.text), items: items.map((i) => i.text) };
        }),
      };
    }),
  );

  // Requirements: the quote must exist in the job and is shown with the job's own wording;
  // evidence must be résumé units.
  let droppedQuotes = 0;
  const requirementMatches: ApplicationKit['requirementMatches'] = [];
  for (const requirement of selection.requirements) {
    assertUnique(requirement.evidence, 'duplicate_evidence');
    const evidence = requirement.evidence.map((id) => unit(id).text);
    const quote = findQuoteInJob(job.description, requirement.quote);
    if (!quote) {
      droppedQuotes += 1;
      continue;
    }
    requirementMatches.push({ quote, evidence });
  }

  // Answers: personal questions were never sent; the rest need résumé evidence.
  const sent = new Set(questions.filter((q) => !q.personal).map((q) => q.id));
  assertUnique(
    selection.answers.map((a) => a.question),
    'duplicate_answer',
  );
  const evidenceByQuestion = new Map<string, string[]>();
  for (const answer of selection.answers) {
    if (!sent.has(answer.question)) throw new KitSelectionError('unknown_question');
    assertUnique(answer.evidence, 'duplicate_evidence');
    evidenceByQuestion.set(
      answer.question,
      answer.evidence.map((id) => unit(id).text),
    );
  }
  const answers: ApplicationKit['answers'] = questions.map((question) => {
    if (question.personal)
      return { question: question.text, status: 'needs_input', reason: 'personal', answer: null };
    const evidence = evidenceByQuestion.get(question.id) ?? [];
    if (!evidence.length)
      return {
        question: question.text,
        status: 'needs_input',
        reason: 'no_evidence',
        answer: null,
      };
    return {
      question: question.text,
      status: 'answered',
      reason: null,
      answer: ['Com base no meu currículo:', ...evidence.map((text) => `- ${text}`)].join('\n'),
    };
  });

  return {
    tailoredResume,
    coverLetter: renderCoverLetter(structure, job, requirementMatches),
    requirementMatches,
    answers,
    droppedQuotes,
  };
}

function renderCoverLetter(
  structure: ResumeStructure,
  job: KitJob,
  matches: ApplicationKit['requirementMatches'],
) {
  const company = job.company?.trim();
  // A requirement without evidence is shown in the kit, never claimed in the letter.
  const points = matches
    .filter((match) => match.evidence.length > 0)
    .slice(0, KIT_LETTER_MAX_MATCHES)
    .map((match) => `- Sobre "${match.quote}": ${match.evidence[0]}`);
  const body = points.length
    ? ['Separei alguns pontos do meu currículo ligados ao que a vaga pede:', '', ...points]
    : ['Meu currículo segue junto com esta mensagem.'];
  const signature = structure.header[0];
  return [
    company ? `Olá, equipe ${company}.` : 'Olá.',
    '',
    `Tenho interesse na vaga de ${job.title}.`,
    '',
    ...body,
    '',
    'Fico à disposição para conversar.',
    ...(signature ? ['', signature] : []),
  ].join('\n');
}
