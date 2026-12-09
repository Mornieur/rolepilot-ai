import 'server-only';

import { aiJobAnalysisSchema } from '@/features/ai-job-analysis/schema';
import type {
  GeneratedAiJobAnalysis,
  PersistedAiJobAnalysis,
} from '@/features/ai-job-analysis/types';
import { getSupabaseServerClient } from '@/features/profiles/server/supabase';
import type { JobAiAnalysisRow } from '@/features/profiles/types/database';
import type { DataClient } from '@/features/auth/server/user-client';
import { PagedReadError, readAllPages } from '@/lib/paged-reads';

export class JobAiAnalysisDataError extends Error {
  /** Safe diagnostic code (PostgREST code or HTTP status), never request data. */
  readonly code?: string;
  readonly operation?: string;
  constructor(
    message = 'As análises salvas estão indisponíveis agora. Tente novamente.',
    code?: string,
    operation?: string,
  ) {
    super(message);
    this.code = code;
    this.operation = operation;
  }
}

function mapRow(row: JobAiAnalysisRow): PersistedAiJobAnalysis {
  const analysis = aiJobAnalysisSchema.safeParse(row.result);
  if (
    !analysis.success ||
    row.provider !== 'gemini' ||
    row.recommendation !== analysis.data.recommendation ||
    row.confidence !== analysis.data.confidence
  )
    throw new JobAiAnalysisDataError('Uma análise salva é inválida.');
  return {
    id: row.id,
    profileId: row.profile_id,
    jobId: row.job_id,
    provider: 'gemini',
    model: row.model,
    schemaVersion: row.schema_version,
    analysis: analysis.data,
    latencyMs: row.latency_ms,
    inputTokens: row.input_tokens,
    outputTokens: row.output_tokens,
    totalTokens: row.total_tokens,
    inputFingerprint: row.input_fingerprint,
    createdAt: row.created_at,
  };
}

export const toPersistedAiJobAnalysis = mapRow;

export async function persistSuccessfulAiAnalysis(input: GeneratedAiJobAnalysis) {
  const { data, error } = await getSupabaseServerClient()
    .from('job_ai_analyses')
    .insert({
      profile_id: input.profileId,
      job_id: input.jobId,
      provider: input.provider,
      model: input.model,
      schema_version: input.schemaVersion,
      result: input.analysis,
      recommendation: input.analysis.recommendation,
      confidence: input.analysis.confidence,
      latency_ms: input.latencyMs,
      input_tokens: input.inputTokens,
      output_tokens: input.outputTokens,
      total_tokens: input.totalTokens,
      input_fingerprint: input.inputFingerprint,
    })
    .select()
    .single();
  if (error || !data) throw new JobAiAnalysisDataError('Não foi possível salvar a análise de IA.');
  return mapRow(data);
}

export async function getLatestAiAnalysis(profileId: string, jobId: string) {
  const { data, error } = await getSupabaseServerClient()
    .from('job_ai_analyses')
    .select('*')
    .eq('profile_id', profileId)
    .eq('job_id', jobId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new JobAiAnalysisDataError();
  return data ? mapRow(data) : null;
}

/**
 * The latest analysis of each given job for one profile. Reads the profile's analyses page by
 * page (newest first) and joins with the jobs in the server: an `in.(...)` filter with every
 * eligible job id would grow with the catalogue and hit the gateway's URL limit.
 */
export async function listLatestAiAnalysesForJobs(
  profileId: string,
  jobIds: readonly string[],
  client: DataClient = getSupabaseServerClient(),
) {
  if (!jobIds.length) return {} as Record<string, PersistedAiJobAnalysis>;
  const wanted = new Set(jobIds);
  let rows: JobAiAnalysisRow[];
  try {
    rows = await readAllPages<JobAiAnalysisRow>('carregar análises', (from, to) =>
      client
        .from('job_ai_analyses')
        .select('*')
        .eq('profile_id', profileId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to),
    );
  } catch (error) {
    if (error instanceof PagedReadError)
      throw new JobAiAnalysisDataError(
        'As análises salvas estão indisponíveis agora. Tente novamente.',
        error.code,
        error.operation,
      );
    throw error;
  }
  const latest: Record<string, PersistedAiJobAnalysis> = {};
  for (const row of rows) {
    if (!wanted.has(row.job_id) || latest[row.job_id]) continue;
    latest[row.job_id] = mapRow(row);
  }
  return latest;
}
