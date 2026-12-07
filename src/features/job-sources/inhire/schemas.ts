import { z } from 'zod';

/** InHire tenant: the subdomain in `https://<tenant>.inhire.app`. */
export const inhireTenantSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/, 'Use o identificador em <tenant>.inhire.app.');

const jobIdSchema = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z0-9-]+$/);
const optionalText = z.string().nullable().optional();

export const inhireCareerPageSchema = z.object({
  tenantName: z.string().nullable().optional(),
  jobsPage: z.array(z.unknown()),
});

export const inhireListedJobSchema = z.object({
  jobId: jobIdSchema,
  displayName: z.string().trim().min(1),
  status: optionalText,
  workplaceType: optionalText,
  location: optionalText,
});

export const inhireJobDetailSchema = z.object({
  jobId: jobIdSchema,
  displayName: z.string().trim().min(1),
  status: optionalText,
  description: optionalText,
  workplaceType: optionalText,
  location: optionalText,
  locationComplement: optionalText,
  updatedAt: optionalText,
  lastPublishedAt: optionalText,
  publishedAt: optionalText,
});

export type InhireListedJob = z.output<typeof inhireListedJobSchema>;
export type InhireJobDetail = z.output<typeof inhireJobDetailSchema>;
