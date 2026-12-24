import 'server-only';
import type { PersistedJob } from '@/types/domain';
import {
  COLLECTED_JOBS_PAGE_SIZE,
  PersistedJobDataError,
  listCollectedJobsPage,
} from '@/features/jobs/server/persisted-jobs';
import { SupabaseConfigurationError } from '@/features/profiles/server/supabase';
export async function loadPersistedJobs(page = 1): Promise<{
  jobs: PersistedJob[] | null;
  error: string | null;
  total?: number;
  page?: number;
  pageSize?: number;
}> {
  try {
    const result = await listCollectedJobsPage(page);
    return {
      jobs: result.jobs,
      error: null,
      total: result.total,
      page,
      pageSize: COLLECTED_JOBS_PAGE_SIZE,
    };
  } catch (error) {
    if (error instanceof SupabaseConfigurationError || error instanceof PersistedJobDataError)
      return { jobs: null, error: error.message };
    return { jobs: null, error: 'Não foi possível carregar as vagas coletadas.' };
  }
}
