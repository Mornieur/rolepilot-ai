import { describe, expect, it, vi } from 'vitest';

const dependencies = vi.hoisted(() => ({ jobs: vi.fn(), companies: vi.fn(), statuses: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('@/features/jobs/server/persisted-jobs', () => ({ listPersistedJobs: dependencies.jobs }));
vi.mock('@/features/companies/server/target-companies', () => ({
  listTargetCompanies: dependencies.companies,
}));
vi.mock('@/features/job-actions/server/job-statuses', () => ({
  listStatusesForJobs: dependencies.statuses,
}));
import { loadMatchingDiagnostics } from './load-matching-diagnostics';

const profile = {
  id: 'p1',
  name: 'Maria',
  desiredRoles: [],
  acceptedSeniorities: [],
  requiredSkills: [],
  preferredSkills: [],
  excludedSkills: [],
  acceptedWorkModels: [],
  locations: [],
};
describe('loadMatchingDiagnostics', () => {
  it('uses one batched jobs read, one companies read, and one decisions read with no write dependency', async () => {
    dependencies.jobs.mockResolvedValue([]);
    dependencies.companies.mockResolvedValue([]);
    dependencies.statuses.mockResolvedValue({});
    const diagnostics = await loadMatchingDiagnostics(profile);
    expect(diagnostics).not.toHaveProperty('queryCount');
    expect(dependencies.jobs).toHaveBeenCalledTimes(1);
    expect(dependencies.companies).toHaveBeenCalledTimes(1);
    expect(dependencies.statuses).toHaveBeenCalledTimes(1);
    expect(dependencies.statuses).toHaveBeenCalledWith('p1', [], undefined);
  });
  it('propagates the repository error with its code, for the section diagnostics', async () => {
    // The page wraps this loader in loadSection, which shows only operation, code and
    // reference; the message itself never reaches the person.
    const failure = Object.assign(new Error('provider details'), { code: 'HTTP_400' });
    dependencies.jobs.mockRejectedValue(failure);
    dependencies.companies.mockResolvedValue([]);
    await expect(loadMatchingDiagnostics(profile)).rejects.toBe(failure);
  });
});
