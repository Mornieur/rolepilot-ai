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
        blocks: z.array(z.strictObject({ block: blockId, items: z.array(unitId).max(40) })).max(40),
      }),
    )
    .max(30),
  answers: z
    .array(z.strictObject({ question: questionId, evidence: z.array(unitId).max(3) }))
    .max(10),
});
export type KitSelection = z.infer<typeof kitSelectionSchema>;

/** Drops keywords outside the subset Gemini accepted for v1 contracts; Zod still enforces them. */
function stripUnsupported(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(stripUnsupported);
  if (!node || typeof node !== 'object') return node;
  return Object.fromEntries(
    Object.entries(node)
      .filter(([key]) => key !== '$schema' && key !== 'pattern')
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
    z.strictObject({ quote: z.string(), evidence: z.array(z.string()).min(1) }),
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
});
export type ApplicationKit = z.infer<typeof applicationKitSchema>;
