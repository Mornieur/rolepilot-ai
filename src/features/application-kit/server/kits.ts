import 'server-only';

import { applicationKitSchema, type ApplicationKit } from '@/features/application-kit/schema';
import { getSupabaseServerClient } from '@/features/profiles/server/supabase';
import type { ApplicationKitRow } from '@/features/profiles/types/database';

export const KIT_HISTORY_LIMIT = 6;
const LOCK_STALE_SECONDS = 120;

export class ApplicationKitDataError extends Error {
  constructor(message = 'Os kits salvos estão indisponíveis agora. Tente novamente.') {
    super(message);
  }
}

/** The request id already has a stored kit (a parallel submit of the same click won the race). */
export class DuplicateKitRequestError extends Error {}

export type StoredApplicationKit = {
  id: string;
  profileId: string;
  jobId: string;
  requestId: string;
  resumeFingerprint: string;
  resumeUpdatedAt: string;
  questions: string[];
  kit: ApplicationKit;
  model: string;
  createdAt: string;
};

export type NewApplicationKit = Omit<StoredApplicationKit, 'id' | 'createdAt'> & {
  schemaVersion: string;
  latencyMs: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
};

function toStored(row: ApplicationKitRow): StoredApplicationKit | null {
  const kit = applicationKitSchema.safeParse(row.kit);
  const questions = Array.isArray(row.questions)
    ? row.questions.filter((q): q is string => typeof q === 'string')
    : [];
  // A row written by an incompatible version is skipped instead of breaking the page.
  if (!kit.success) return null;
  return {
    id: row.id,
    profileId: row.profile_id,
    jobId: row.job_id,
    requestId: row.request_id,
    resumeFingerprint: row.resume_fingerprint,
    resumeUpdatedAt: row.resume_updated_at,
    questions,
    kit: kit.data,
    model: row.model,
    createdAt: row.created_at,
  };
}

/** Newest first. Callers must have authorized the profile and the job's visibility. */
export async function listApplicationKits(profileId: string, jobId: string) {
  const { data, error } = await getSupabaseServerClient()
    .from('application_kits')
    .select('*')
    .eq('profile_id', profileId)
    .eq('job_id', jobId)
    .order('created_at', { ascending: false })
    .limit(KIT_HISTORY_LIMIT);
  if (error) throw new ApplicationKitDataError();
  return (data ?? []).map(toStored).filter((kit): kit is StoredApplicationKit => kit !== null);
}

/** A kit already stored for this click, so a resubmission returns it instead of regenerating. */
export async function findApplicationKitByRequest(
  requestId: string,
  profileId: string,
  jobId: string,
) {
  const { data, error } = await getSupabaseServerClient()
    .from('application_kits')
    .select('*')
    .eq('request_id', requestId)
    .eq('profile_id', profileId)
    .eq('job_id', jobId)
    .maybeSingle();
  if (error) throw new ApplicationKitDataError();
  return data ? toStored(data) : null;
}

export async function insertApplicationKit(input: NewApplicationKit) {
  const { data, error } = await getSupabaseServerClient()
    .from('application_kits')
    .insert({
      profile_id: input.profileId,
      job_id: input.jobId,
      request_id: input.requestId,
      resume_fingerprint: input.resumeFingerprint,
      resume_updated_at: input.resumeUpdatedAt,
      questions: input.questions,
      kit: input.kit,
      schema_version: input.schemaVersion,
      provider: 'gemini',
      model: input.model,
      latency_ms: input.latencyMs,
      input_tokens: input.inputTokens,
      output_tokens: input.outputTokens,
      total_tokens: input.totalTokens,
    })
    .select()
    .single();
  if (error?.code === '23505') throw new DuplicateKitRequestError();
  const stored = data ? toStored(data) : null;
  if (error || !stored)
    throw new ApplicationKitDataError('O kit não pôde ser salvo. Tente novamente.');
  return stored;
}

/**
 * Stores the person's edit beside the generated résumé, or removes it (`null`). The generated
 * text is never changed. Null when the kit does not belong to that profile and job. Callers must
 * have authorized the profile and the job's visibility.
 */
export async function saveKitResumeEdit(
  kitId: string,
  profileId: string,
  jobId: string,
  editedResume: string | null,
) {
  const client = getSupabaseServerClient();
  const { data, error } = await client
    .from('application_kits')
    .select('*')
    .eq('id', kitId)
    .eq('profile_id', profileId)
    .eq('job_id', jobId)
    .maybeSingle();
  if (error) throw new ApplicationKitDataError();
  const stored = data ? toStored(data) : null;
  if (!stored) return null;
  const kit: ApplicationKit = { ...stored.kit };
  if (editedResume === null || editedResume === kit.tailoredResume) delete kit.editedResume;
  else kit.editedResume = editedResume;
  const { data: updated, error: updateError } = await client
    .from('application_kits')
    .update({ kit })
    .eq('id', kitId)
    .eq('profile_id', profileId)
    .eq('job_id', jobId)
    .select()
    .single();
  const result = updated ? toStored(updated) : null;
  if (updateError || !result)
    throw new ApplicationKitDataError('A edição não pôde ser salva. Tente novamente.');
  return result;
}

/**
 * The lock token, or null when another generation for the same profile and job is running.
 * Release with the token so a lock taken over after expiry is never deleted by its old holder.
 */
export async function tryLockApplicationKit(
  profileId: string,
  jobId: string,
): Promise<string | null> {
  const { data, error } = await getSupabaseServerClient().rpc('try_lock_application_kit', {
    p_profile_id: profileId,
    p_job_id: jobId,
    p_stale_seconds: LOCK_STALE_SECONDS,
  });
  if (error) throw new ApplicationKitDataError();
  return typeof data === 'string' ? data : null;
}

export async function releaseApplicationKitLock(profileId: string, jobId: string, token: string) {
  await getSupabaseServerClient()
    .from('application_kit_locks')
    .delete()
    .eq('profile_id', profileId)
    .eq('job_id', jobId)
    .eq('locked_at', token);
}
