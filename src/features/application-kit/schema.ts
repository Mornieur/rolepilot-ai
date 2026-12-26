import { z } from 'zod';

export const APPLICATION_KIT_SCHEMA_VERSION = '1';

const unitId = z.string().regex(/^U\d{1,4}$/);
const blockId = z.string().regex(/^B\d{1,4}$/);
const sectionId = z.string().regex(/^S\d{1,3}$/);
const questionId = z.string().regex(/^Q\d{1,2}$/);

/**
 * What the model may return: identifiers and literal quotes only. There is no free-text field,
 * so nothing it writes is ever shown as a fact. `repairKitSelection` runs first.
 */
export const kitSelectionSchema = z.strictObject({
  requirements: z
    .array(
      z.strictObject({
        quote: z.string().trim().min(12).max(200),
        evidence: z.array(unitId).max(3),
      }),
    )
    .max(6),
  sections: z
    .array(
      z.strictObject({
        section: sectionId,
        blocks: z
          .array(z.strictObject({ block: blockId, items: z.array(unitId).max(200) }))
          .max(200),
      }),
    )
    .max(30),
  answers: z
    .array(z.strictObject({ question: questionId, evidence: z.array(unitId).max(3) }))
    .max(10),
});
export type KitSelection = z.infer<typeof kitSelectionSchema>;

type Loose = Record<string, unknown>;
const isObject = (value: unknown): value is Loose =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const objects = (value: unknown) => (Array.isArray(value) ? value.filter(isObject) : []);

export type RepairedKitSelection = {
  selection: KitSelection;
  /** Quotes outside 12–200 characters. */
  droppedQuotes: number;
  /** References that do not exist, sit in the wrong place or repeat another one. */
  discardedIds: number;
  /** Nothing in the answer points to the résumé or the job: there is no kit to build. */
  unusable: boolean;
};

/**
 * Keeps the valid part of the model's answer. Only identifiers and quotes are read, and what is
 * shown is always the résumé's or the job's own text, so discarding a wrong id can lose an ordering
 * or an evidence, but never adds a fact. Models often list plain lines as items, above all when the
 * résumé has few bullets; those lines are always kept in the résumé, so the id is just ignored.
 */
export function repairKitSelection(
  output: unknown,
  known: {
    units: ReadonlyMap<string, { kind: 'line' | 'item'; blockId: string }>;
    blocks: ReadonlyMap<string, { sectionId: string }>;
    sections: ReadonlyArray<{ id: string }>;
  },
  questionIds: ReadonlySet<string>,
): RepairedKitSelection {
  const answer = isObject(output) ? output : {};
  let droppedQuotes = 0;
  let discardedIds = 0;
  const pick = (value: unknown, valid: (id: string) => boolean, max = Infinity) => {
    const listed: unknown[] = Array.isArray(value) ? value : [];
    const kept = [...new Set(listed)].filter(
      (id): id is string => typeof id === 'string' && valid(id),
    );
    discardedIds += listed.length - kept.length;
    return kept.slice(0, max);
  };
  /** Entries with a valid id, the first one for each id. */
  const entries = (value: unknown, key: string, valid: (id: string) => boolean) => {
    const found = new Map<string, Loose>();
    for (const entry of objects(value)) {
      const id = entry[key];
      if (typeof id === 'string' && valid(id) && !found.has(id)) found.set(id, entry);
      else discardedIds += 1;
    }
    return [...found];
  };
  const isUnit = (id: string) => known.units.has(id);

  const requirements: KitSelection['requirements'] = [];
  for (const entry of objects(answer.requirements)) {
    const quote = typeof entry.quote === 'string' ? entry.quote.trim() : '';
    const evidence = pick(entry.evidence, isUnit, 3);
    if (quote.length < 12 || quote.length > 200) droppedQuotes += 1;
    else requirements.push({ quote, evidence });
  }
  const sections = entries(answer.sections, 'section', (id) =>
    known.sections.some((section) => section.id === id),
  ).map(([section, entry]) => ({
    section,
    blocks: entries(entry.blocks, 'block', (id) => known.blocks.get(id)?.sectionId === section).map(
      ([block, chosen]) => ({
        block,
        items: pick(chosen.items, (id) => {
          const unit = known.units.get(id);
          return unit?.kind === 'item' && unit.blockId === block;
        }),
      }),
    ),
  }));
  const answers = entries(answer.answers, 'question', (id) => questionIds.has(id)).map(
    ([question, entry]) => ({ question, evidence: pick(entry.evidence, isUnit, 3) }),
  );

  const pointsSomewhere =
    requirements.length > 0 ||
    sections.some((section) => section.blocks.length > 0) ||
    answers.some((entry) => entry.evidence.length > 0);
  const contract = ['requirements', 'sections', 'answers'];
  const wellFormed =
    isObject(output) &&
    contract.every((key) => Array.isArray(output[key])) &&
    Object.keys(output).length === contract.length;
  return {
    selection: { requirements: requirements.slice(0, 6), sections, answers },
    droppedQuotes,
    discardedIds,
    // A clean answer may legitimately be empty; a broken one must have something worth keeping.
    unusable: !pointsSomewhere && (!wellFormed || discardedIds > 0),
  };
}

/** Gemini refuses a schema with long array limits (HTTP 400), above all nested ones. */
const GEMINI_MAX_ITEMS = 10;

/** Drops what Gemini does not accept in a response schema; Zod still enforces all of it. */
function stripUnsupported(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(stripUnsupported);
  if (!node || typeof node !== 'object') return node;
  return Object.fromEntries(
    Object.entries(node)
      .filter(
        ([key, value]) =>
          key !== '$schema' &&
          key !== 'pattern' &&
          !(key === 'maxItems' && (value as number) > GEMINI_MAX_ITEMS),
      )
      .map(([key, value]) => [key, stripUnsupported(value)]),
  );
}

function geminiJsonSchema(schema: z.ZodType) {
  return stripUnsupported(z.toJSONSchema(schema, { io: 'output' })) as z.core.JSONSchema.JSONSchema;
}
export const kitSelectionJsonSchema = geminiJsonSchema(kitSelectionSchema);

/** The rendered kit that is stored and shown; every sentence comes from fixed templates. */
export const applicationKitSchema = z.strictObject({
  tailoredResume: z.string().min(1),
  coverLetter: z.string().min(1),
  requirementMatches: z.array(
    // An empty list means the ad asks for it and nothing in the résumé was pointed as evidence.
    z.strictObject({ quote: z.string(), evidence: z.array(z.string()) }),
  ),
  answers: z.array(
    z.strictObject({
      question: z.string(),
      status: z.enum(['answered', 'needs_input']),
      reason: z.enum(['personal', 'no_evidence']).nullable(),
      answer: z.string().nullable(),
    }),
  ),
  droppedQuotes: z.number().int().min(0),
  /** The person's own edit of `tailoredResume`; the generated version is always kept. */
  editedResume: z.string().min(1).optional(),
});
export type ApplicationKit = z.infer<typeof applicationKitSchema>;
