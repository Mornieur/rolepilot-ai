import { z } from 'zod';

export const RESUME_MAX_CHARS = 30_000;
export const RESUME_MIN_CHARS = 20;
export const resumeSources = ['pasted', 'pdf'] as const;
export type ResumeSource = (typeof resumeSources)[number];

const content = z
  .string()
  .trim()
  .min(RESUME_MIN_CHARS, `Escreva ou importe pelo menos ${RESUME_MIN_CHARS} caracteres.`)
  .max(
    RESUME_MAX_CHARS,
    `O currículo pode ter até ${RESUME_MAX_CHARS.toLocaleString('pt-BR')} caracteres.`,
  )
  // NUL is rejected by Postgres text; refuse it with a clear message instead of a failed save.
  .refine(
    (value) => !value.includes('\u0000'),
    'O texto tem caracteres inválidos. Cole-o de novo.',
  );

/** Shared by the client (instant feedback with React Hook Form) and the server action. */
export const resumeFormSchema = z.object({
  content,
  source: z.enum(resumeSources),
  confirmed: z.boolean().refine((value) => value, 'Confirme que revisou o texto antes de salvar.'),
});
export type ResumeFormValues = z.input<typeof resumeFormSchema>;

export const resumeSubmissionSchema = resumeFormSchema.extend({
  profileId: z.uuid('Perfil inválido.'),
});

export function parseResumeFormData(formData: FormData) {
  return resumeSubmissionSchema.safeParse({
    profileId: formData.get('profileId'),
    content: formData.get('content'),
    source: formData.get('source'),
    confirmed: formData.get('confirmed') === 'true',
  });
}
