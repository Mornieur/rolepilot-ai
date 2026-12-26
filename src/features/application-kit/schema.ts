import { z } from 'zod';

export const APPLICATION_KIT_SCHEMA_VERSION = '1';

const unitId = z.string().regex(/^U\d{1,4}$/);
const blockId = z.string().regex(/^B\d{1,4}$/);
const sectionId = z.string().regex(/^S\d{1,3}$/);
const questionId = z.string().regex(/^Q\d{1,2}$/);

/**
 * What the model may return: identifiers and literal quotes only. There is no free-text field,
 * so nothing it writes is ever shown as a fact. Unknown keys reject the whole answer.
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
const unique = (value: unknown, max = Infinity) =>
  Array.isArray(value) ? [...new Set(value)].slice(0, max) : value;
/** Keeps the first entry for each id; entries without a readable id stay for Zod to reject. */
const uniqueBy = (list: unknown[], key: string) =>
  list.filter(
    (entry, index) =>
      !isObject(entry) || list.findIndex((o) => isObject(o) && o[key] === entry[key]) === index,
  );

/**
 * Repairs slips that cannot introduce a fact, before the strict validation: repeated ids, lists
 * above the limit, a block's own lines listed among its items, and quotes outside 12–200
 * characters (dropped and counted). Unknown ids, moved results and extra fields are left as they
 * are, so they still reject the whole answer.
 */
export function repairKitSelection(
  output: unknown,
  known: { units: ReadonlyMap<string, { kind: 'line' | 'item'; blockId: string }> },
): { selection: unknown; droppedQuotes: number } {
  if (!isObject(output)) return { selection: output, droppedQuotes: 0 };
  let droppedQuotes = 0;
  const requirements = Array.isArray(output.requirements)
    ? output.requirements
        .map((entry) =>
          isObject(entry) ? { ...entry, evidence: unique(entry.evidence, 3) } : entry,
        )
        .filter((entry) => {
          if (!isObject(entry) || typeof entry.quote !== 'string') return true;
          const length = entry.quote.trim().length;
          const evidence = Array.isArray(entry.evidence) ? entry.evidence : [];
          if ((length >= 12 && length <= 200) || !evidence.every((id) => known.units.has(id)))
            return true;
          droppedQuotes += 1;
          return false;
        })
        .slice(0, 6)
    : output.requirements;
  const sections = Array.isArray(output.sections)
    ? uniqueBy(output.sections, 'section').map((section) =>
        isObject(section) && Array.isArray(section.blocks)
          ? {
              ...section,
              blocks: uniqueBy(section.blocks, 'block').map((block) =>
                isObject(block) && Array.isArray(block.items)
                  ? {
                      ...block,
                      items: [...new Set(block.items)].filter((id) => {
                        const unit = known.units.get(id as string);
                        return !(unit?.kind === 'line' && unit.blockId === block.block);
                      }),
                    }
                  : block,
              ),
            }
          : section,
      )
    : output.sections;
  const answers = Array.isArray(output.answers)
    ? uniqueBy(output.answers, 'question').map((entry) =>
        isObject(entry) ? { ...entry, evidence: unique(entry.evidence, 3) } : entry,
      )
    : output.answers;
  return { selection: { ...output, requirements, sections, answers }, droppedQuotes };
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
