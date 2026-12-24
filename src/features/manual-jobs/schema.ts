import { z } from 'zod';

import { isPostOnlyJob, parseLinkedInPostUrl } from '@/features/manual-jobs/linkedin';
import { parseManualJobUrl, jobUrlErrorMessages } from '@/features/manual-jobs/url';

export const manualWorkModels = ['Remote', 'Hybrid', 'On-site'] as const;
export const manualWorkModelLabels: Record<(typeof manualWorkModels)[number], string> = {
  Remote: 'Remoto',
  Hybrid: 'Híbrido',
  'On-site': 'Presencial',
};

const text = (label: string, max: number) =>
  z.string().trim().min(1, `Informe ${label}.`).max(max, `Use no máximo ${max} caracteres.`);

export const manualJobInputSchema = z
  .object({
    profileId: z.uuid('Perfil inválido.'),
    /** The ad's own page. Optional when only a LinkedIn post is known. */
    url: z.string().trim().max(2000, 'O link é longo demais.'),
    postUrl: z.string().trim().max(2000, 'O link é longo demais.'),
    title: text('o cargo', 200),
    companyName: text('a empresa', 120),
    location: z
      .string()
      .trim()
      .max(120, 'Use no máximo 120 caracteres.')
      .transform((value) => value || null),
    workModel: z
      .enum(['', ...manualWorkModels])
      .transform((value) => (value === '' ? null : value)),
    description: z
      .string()
      .trim()
      .min(20, 'Cole a descrição da vaga (pelo menos 20 caracteres).')
      .max(20_000, 'A descrição deve ter no máximo 20.000 caracteres.'),
  })
  .transform((input, context) => {
    const post = input.postUrl ? parseLinkedInPostUrl(input.postUrl) : null;
    if (input.postUrl && !post) {
      context.addIssue({
        code: 'custom',
        path: ['postUrl'],
        message:
          'Este link não identifica uma publicação. No LinkedIn, use “Copiar link da publicação”.',
      });
      return z.NEVER;
    }
    if (!input.url && !post) {
      context.addIssue({
        code: 'custom',
        path: ['url'],
        message: 'Informe o link da vaga ou, se só houver a publicação, o link dela.',
      });
      return z.NEVER;
    }
    const parsed = parseManualJobUrl(input.url || post!.url);
    if (!parsed.ok) {
      context.addIssue({
        code: 'custom',
        path: ['url'],
        message: jobUrlErrorMessages[parsed.error],
      });
      return z.NEVER;
    }
    // A post pasted in the ad field is still only a post.
    const postOnly = isPostOnlyJob({
      provider: 'manual',
      sourcePlatform: parsed.value.platform,
      externalId: parsed.value.externalId,
    });
    return {
      ...input,
      source: parsed.value,
      post: post ?? (postOnly ? parseLinkedInPostUrl(parsed.value.canonicalUrl) : null),
      postOnly,
    };
  });

export type ManualJobInput = z.output<typeof manualJobInputSchema>;

export function parseManualJobFormData(formData: FormData) {
  const value = (key: string) => {
    const entry = formData.get(key);
    return typeof entry === 'string' ? entry : '';
  };
  return manualJobInputSchema.safeParse({
    profileId: value('profileId'),
    url: value('url'),
    postUrl: value('postUrl'),
    title: value('title'),
    companyName: value('companyName'),
    location: value('location'),
    workModel: value('workModel'),
    description: value('description'),
  });
}
