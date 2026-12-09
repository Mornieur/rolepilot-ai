import { z } from 'zod';

import { matchingDefaults, remoteScopes, seniorities, workModels } from '@/types/domain';

const listItem = z
  .string()
  .trim()
  .min(1, 'Os itens não podem ficar vazios.')
  .max(80, 'Cada item deve ter no máximo 80 caracteres.');
const list = (minimum = 0, message = '') =>
  z
    .array(listItem)
    .min(minimum, message)
    .max(20, 'Use no máximo 20 itens.')
    .transform((items) => {
      const seen = new Set<string>();
      return items.filter((item) => {
        const key = item.toLocaleLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    });

export const candidateProfileInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Informe o nome do perfil.')
    .max(100, 'O nome deve ter no máximo 100 caracteres.'),
  desiredRoles: list(1, 'Adicione ao menos um cargo desejado.'),
  acceptedSeniorities: z
    .array(z.enum(seniorities))
    .min(1, 'Escolha ao menos uma senioridade.')
    .transform((items) => [...new Set(items)]),
  requiredSkills: list(1, 'Adicione ao menos uma competência obrigatória.'),
  preferredSkills: list(),
  excludedSkills: list(),
  acceptedWorkModels: z
    .array(z.enum(workModels))
    .min(1, 'Escolha ao menos um modelo de trabalho.')
    .transform((items) => [...new Set(items)]),
  locations: list(1, 'Adicione ao menos uma localização.'),
  seniorityBlocking: z.boolean().default(matchingDefaults.seniorityBlocking),
  remoteScope: z.enum(remoteScopes).default(matchingDefaults.remoteScope),
  requiredCoveragePercent: z.coerce
    .number({ message: 'Informe um número de 0 a 100.' })
    .int('Use um número inteiro de 0 a 100.')
    .min(0, 'Use um número de 0 a 100.')
    .max(100, 'Use um número de 0 a 100.')
    .default(matchingDefaults.requiredCoveragePercent),
});

export const candidateProfileIdSchema = z.string().uuid('O identificador do perfil é inválido.');
export type CandidateProfileInput = z.output<typeof candidateProfileInputSchema>;

const splitList = (value: FormDataEntryValue | null) =>
  typeof value === 'string' ? value.split(',').filter((item) => item.trim()) : [];
const optionalNumber = (value: FormDataEntryValue | null) =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
const selectedValues = (formData: FormData, field: string) =>
  formData.getAll(field).filter((value): value is string => typeof value === 'string');

export function parseCandidateProfileFormData(formData: FormData) {
  return candidateProfileInputSchema.safeParse({
    name: formData.get('name'),
    desiredRoles: splitList(formData.get('desiredRoles')),
    acceptedSeniorities: selectedValues(formData, 'acceptedSeniorities'),
    requiredSkills: splitList(formData.get('requiredSkills')),
    preferredSkills: splitList(formData.get('preferredSkills')),
    excludedSkills: splitList(formData.get('excludedSkills')),
    acceptedWorkModels: selectedValues(formData, 'acceptedWorkModels'),
    locations: splitList(formData.get('locations')),
    seniorityBlocking: formData.get('seniorityBlocking') === 'on',
    remoteScope: formData.get('remoteScope') ?? undefined,
    requiredCoveragePercent: optionalNumber(formData.get('requiredCoveragePercent')),
  });
}
