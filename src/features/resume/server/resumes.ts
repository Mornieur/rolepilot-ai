import 'server-only';

import type { ResumeSource } from '@/features/resume/schema';
import { getSupabaseServerClient } from '@/features/profiles/server/supabase';

export type CandidateResume = {
  profileId: string;
  content: string;
  source: ResumeSource;
  updatedAt: string;
};

export class ResumeDataError extends Error {
  constructor(message = 'Não foi possível acessar o currículo. Tente novamente.') {
    super(message);
  }
}

const toResume = (row: {
  profile_id: string;
  content: string;
  source: string;
  updated_at: string;
}): CandidateResume => ({
  profileId: row.profile_id,
  content: row.content,
  source: row.source === 'pdf' ? 'pdf' : 'pasted',
  updatedAt: row.updated_at,
});

/** Callers must have authorized `profileId` for the current user. */
export async function getResume(profileId: string): Promise<CandidateResume | null> {
  const { data, error } = await getSupabaseServerClient()
    .from('candidate_resumes')
    .select('*')
    .eq('profile_id', profileId)
    .maybeSingle();
  if (error) throw new ResumeDataError();
  return data ? toResume(data) : null;
}

/** Callers must have authorized `profileId` for the current user. */
export async function saveResume(input: {
  profileId: string;
  content: string;
  source: ResumeSource;
}): Promise<CandidateResume> {
  const { data, error } = await getSupabaseServerClient()
    .from('candidate_resumes')
    .upsert(
      { profile_id: input.profileId, content: input.content, source: input.source },
      { onConflict: 'profile_id' },
    )
    .select()
    .single();
  if (error || !data)
    throw new ResumeDataError('Não foi possível salvar o currículo. Tente novamente.');
  return toResume(data);
}
