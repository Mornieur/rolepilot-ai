import { z } from 'zod';

import { normalizeBoardIdentifier } from '@/features/companies/board-identifier';
import { companyPriorities, jobSourceProviders } from '@/types/domain';

const optionalUrl = z
  .string()
  .trim()
  .max(500, 'A URL de carreiras deve ter no máximo 500 caracteres.')
  .transform((value) => value || undefined)
  .pipe(z.url('Informe uma URL válida.').optional());

const targetCompanyFieldsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Informe o nome da empresa.')
    .max(100, 'O nome deve ter no máximo 100 caracteres.'),
  provider: z.enum(jobSourceProviders),
  boardIdentifier: z
    .string()
    .trim()
    .min(1, 'Informe o identificador do painel.')
    .max(120, 'O identificador do painel deve ter no máximo 120 caracteres.')
    .transform((value) => value.toLocaleLowerCase()),
  careersUrl: optionalUrl,
  enabled: z.boolean(),
  priority: z.enum(companyPriorities),
});

export const targetCompanyInputSchema = targetCompanyFieldsSchema.transform((input, context) => {
  const boardIdentifier = normalizeBoardIdentifier(input.provider, input.boardIdentifier);
  if (!boardIdentifier) {
    context.addIssue({
      code: 'custom',
      path: ['boardIdentifier'],
      message:
        input.provider === 'inhire'
          ? 'Use o subdomínio de <tenant>.inhire.app ou cole a URL da página de carreiras.'
          : 'Use o identificador do painel ou cole a URL pública do painel.',
    });
    return z.NEVER;
  }
  return { ...input, boardIdentifier };
});

export const targetCompanyIdSchema = z.string().uuid('O identificador da empresa é inválido.');
export type TargetCompanyInput = z.output<typeof targetCompanyInputSchema>;

export function parseTargetCompanyFormData(formData: FormData) {
  return targetCompanyInputSchema.safeParse({
    name: formData.get('name'),
    provider: formData.get('provider'),
    boardIdentifier: formData.get('boardIdentifier'),
    careersUrl: formData.get('careersUrl'),
    enabled: formData.get('enabled') === 'on',
    priority: formData.get('priority'),
  });
}
