import { z } from 'zod';

import { jobUserStatuses } from '@/types/domain';

export const jobStatusInputSchema = z.object({
  profileId: z.string().uuid('O identificador do perfil é inválido.'),
  jobId: z.string().uuid('O identificador da vaga é inválido.'),
  status: z.enum(jobUserStatuses),
  notes: z.string().trim().max(2000, 'As notas devem ter no máximo 2000 caracteres.').optional(),
});

export type JobStatusInput = z.output<typeof jobStatusInputSchema>;

export const undoJobStatusInputSchema = z.object({
  profileId: z.string().uuid('O identificador do perfil é inválido.'),
  jobId: z.string().uuid('O identificador da vaga é inválido.'),
  expected: z.enum(['saved', 'ignored', 'applied', 'rejected']),
  confirmed: z.literal('1').optional(),
});
