import 'server-only';
import { GoogleGenAI } from '@google/genai';
import { geminiClientOptions } from '@/features/ai-job-analysis/gemini-client-options';
import { evaluateJob } from '@/features/job-evaluation/evaluate';
import { getPersistedJobById } from '@/features/jobs/server/persisted-jobs';
import { isJobVisibleToProfile } from '@/features/jobs/server/job-mapper';
import { getCandidateProfileById } from '@/features/profiles/server/candidate-profiles';
import { aiError, AiJobAnalysisError } from '@/features/ai-job-analysis/errors';
import { AI_JOB_ANALYSIS_INSTRUCTIONS } from '@/features/ai-job-analysis/prompt';
import { shapeAiJobRequest } from '@/features/ai-job-analysis/request-shaping';
import {
  aiJobAnalysisJsonSchema,
  aiJobAnalysisSchema,
  classifyAiAnalysisValidationFailure,
  jsonValueCategory,
  valueAtPath,
} from '@/features/ai-job-analysis/schema';
import { AI_JOB_ANALYSIS_SCHEMA_VERSION } from '@/features/ai-job-analysis/schema';
import { getAiAnalysisInputFingerprint } from '@/features/ai-job-analysis/fingerprint';
import type { AiJobAnalysis, GeneratedAiJobAnalysis } from '@/features/ai-job-analysis/types';

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash-lite';

export function resolveGeminiModel() {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
}

function rejectionExpectedCategory(issue: { code: string; expected?: unknown } | undefined) {
  if (!issue) return 'schema';
  if (issue.code === 'invalid_value') return 'enum';
  if (issue.code === 'too_small' || issue.code === 'too_big') return 'string constraint';
  return typeof issue.expected === 'string' ? issue.expected : issue.code;
}

function stringConstraintMetadata(issue: { code: string } | undefined, value: unknown) {
  if (!issue || typeof value !== 'string') return {};
  const issueDetails = issue as Record<string, unknown>;
  if (issue.code === 'too_small' && typeof issueDetails.minimum === 'number')
    return { minLength: issueDetails.minimum, actualLength: value.length };
  if (issue.code === 'too_big' && typeof issueDetails.maximum === 'number')
    return { maxLength: issueDetails.maximum, actualLength: value.length };
  return {};
}

function isMaxTokenResponse(response: unknown) {
  const finishReason = (response as { candidates?: { finishReason?: unknown }[] }).candidates?.[0]
    ?.finishReason;
  return typeof finishReason === 'string' && /max.?tokens|length/i.test(finishReason);
}

function logStructuredRejection(input: {
  classification: string;
  model: string;
  fieldPath?: string;
  expected?: string;
  actual?: string;
  minLength?: number;
  maxLength?: number;
  actualLength?: number;
}) {
  console.warn(
    [
      'AI structured result rejected:',
      `classification=${input.classification}`,
      `path=${input.fieldPath ?? 'root'}`,
      input.expected ? `expected=${input.expected}` : null,
      input.actual ? `actual=${input.actual}` : null,
      input.minLength !== undefined ? `minLength=${input.minLength}` : null,
      input.maxLength !== undefined ? `maxLength=${input.maxLength}` : null,
      input.actualLength !== undefined ? `actualLength=${input.actualLength}` : null,
      `schema=${AI_JOB_ANALYSIS_SCHEMA_VERSION}`,
      `model=${input.model}`,
    ]
      .filter(Boolean)
      .join(' '),
  );
}
export async function analyzeEligibleJob(profileId: string, jobId: string): Promise<AiJobAnalysis> {
  return (await generateEligibleJobAnalysis(profileId, jobId)).analysis;
}

/** The fingerprint a new analysis of this job would carry now, or null if none can be made. */
export async function currentAnalysisFingerprint(profileId: string, jobId: string) {
  const [profile, job] = await Promise.all([
    getCandidateProfileById(profileId),
    getPersistedJobById(jobId),
  ]);
  if (!profile || !job || !isJobVisibleToProfile(job, profileId)) return null;
  return getAiAnalysisInputFingerprint(profile, job, evaluateJob(profile, job));
}

export async function generateEligibleJobAnalysis(
  profileId: string,
  jobId: string,
): Promise<GeneratedAiJobAnalysis> {
  if (!process.env.GEMINI_API_KEY) throw aiError.configuration();
  const [profile, job] = await Promise.all([
    getCandidateProfileById(profileId),
    getPersistedJobById(jobId),
  ]);
  if (!profile) throw aiError.profile();
  if (!job || !isJobVisibleToProfile(job, profileId)) throw aiError.job();
  // A closed job keeps its analyses as history but gets no new Gemini call.
  if (job.isActive === false) throw aiError.closed();
  const evaluation = evaluateJob(profile, job);
  if (!evaluation.eligible) throw aiError.ineligible();
  const input = shapeAiJobRequest(profile, job, evaluation);
  const model = resolveGeminiModel();
  const startedAt = Date.now();
  try {
    const response = await new GoogleGenAI(
      geminiClientOptions(process.env.GEMINI_API_KEY),
    ).models.generateContent({
      model,
      contents: JSON.stringify(input),
      config: {
        systemInstruction: AI_JOB_ANALYSIS_INSTRUCTIONS,
        responseMimeType: 'application/json',
        responseJsonSchema: aiJobAnalysisJsonSchema,
        maxOutputTokens: 700,
        abortSignal: AbortSignal.timeout(20_000),
      },
    });
    if (!response.text) {
      logStructuredRejection({
        classification: isMaxTokenResponse(response) ? 'incomplete_output' : 'invalid_json',
        model,
      });
      throw aiError.refused();
    }
    let output: unknown;
    try {
      output = JSON.parse(response.text);
    } catch {
      logStructuredRejection({
        classification: isMaxTokenResponse(response) ? 'incomplete_output' : 'invalid_json',
        model,
      });
      throw aiError.invalid();
    }
    const parsed = aiJobAnalysisSchema.safeParse(output);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const rejection = classifyAiAnalysisValidationFailure(parsed.error, output);
      const actualValue = valueAtPath(output, issue?.path ?? []);
      logStructuredRejection({
        classification: rejection.classification,
        fieldPath: rejection.fieldPath,
        expected: rejectionExpectedCategory(issue),
        actual: jsonValueCategory(actualValue),
        ...stringConstraintMetadata(issue, actualValue),
        model,
      });
      throw aiError.invalid();
    }
    if (parsed.data.deterministicAssessment.score !== evaluation.score) {
      logStructuredRejection({
        classification: 'deterministic_score_mismatch',
        fieldPath: 'deterministicAssessment.score',
        expected: 'integer matching deterministic score',
        actual: 'number',
        model,
      });
      throw aiError.invalid();
    }
    const usage = response.usageMetadata;
    return {
      profileId,
      jobId,
      provider: 'gemini',
      model,
      schemaVersion: AI_JOB_ANALYSIS_SCHEMA_VERSION,
      analysis: parsed.data,
      latencyMs: Date.now() - startedAt,
      inputTokens: usage?.promptTokenCount ?? null,
      outputTokens: usage?.candidatesTokenCount ?? null,
      totalTokens: usage?.totalTokenCount ?? null,
      inputFingerprint: getAiAnalysisInputFingerprint(profile, job, evaluation),
    };
  } catch (error) {
    if (error instanceof AiJobAnalysisError) throw error;
    if (error instanceof DOMException && error.name === 'TimeoutError') throw aiError.timeout();
    if (
      typeof error === 'object' &&
      error &&
      'status' in error &&
      (error as { status?: number }).status === 429
    )
      throw aiError.rateLimit();
    if (
      typeof error === 'object' &&
      error &&
      'message' in error &&
      /blocked|safety/i.test(String((error as { message?: unknown }).message))
    )
      throw aiError.refused();
    throw aiError.unavailable();
  }
}
