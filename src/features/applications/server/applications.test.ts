import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  tables: {} as Record<string, unknown>,
  errors: {} as Record<string, unknown>,
  rpc: vi.fn(),
  update: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('@/features/profiles/server/supabase', () => ({
  getSupabaseServerClient: () => ({
    rpc: db.rpc,
    from: (table: string) => {
      const result = () => ({ data: db.tables[table] ?? [], error: db.errors[table] ?? null });
      const query: Record<string, unknown> = {
        eq: () => query,
        // Reads never send id lists: the gateway rejects long URLs (production HTTP 400).
        in: () => {
          throw new Error(`unexpected in() filter on ${table}`);
        },
        order: () => query,
        range: () => query,
        select: () => query,
        update: (values: unknown) => {
          db.update(values);
          return query;
        },
        then: (resolve: (value: unknown) => unknown) => resolve(result()),
      };
      return query;
    },
  }),
}));

import {
  ApplicationTrackingDataError,
  canUndoEvents,
  changeApplicationStage,
  getTrackedApplication,
  listTrackedApplications,
  saveApplicationNotes,
  undoApplicationStage,
} from './applications';

const profileId = '11111111-1111-4111-8111-111111111111';
const jobA = '22222222-2222-4222-8222-222222222222';
const jobB = '33333333-3333-4333-8333-333333333333';
const jobForeign = '44444444-4444-4444-8444-444444444444';
const request = '55555555-5555-4555-8555-555555555555';

const application = (id: string, job_id: string, stage = 'applied') => ({
  id,
  profile_id: profileId,
  job_id,
  stage,
  applied_at: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
});
const event = (id: string, application_id: string, kind: string, at: string, extra = {}) => ({
  id,
  application_id,
  kind,
  from_stage: kind === 'created' ? null : 'applied',
  to_stage: kind === 'correction' ? 'applied' : kind === 'created' ? 'applied' : 'interview',
  undoes_event_id: null,
  request_id: null,
  created_at: at,
  ...extra,
});

beforeEach(() => {
  db.tables = {};
  db.errors = {};
  db.rpc.mockReset();
  db.update.mockReset();
});

describe('canUndoEvents', () => {
  it('follows stack semantics', () => {
    const created = { id: 'c', kind: 'created', undoes_event_id: null };
    const change1 = { id: 'x1', kind: 'change', undoes_event_id: null };
    const change2 = { id: 'x2', kind: 'change', undoes_event_id: null };
    expect(canUndoEvents([created])).toBe(false);
    expect(canUndoEvents([created, change1])).toBe(true);
    const undo2 = { id: 'u2', kind: 'correction', undoes_event_id: 'x2' };
    expect(canUndoEvents([created, change1, change2, undo2])).toBe(true);
    const undo1 = { id: 'u1', kind: 'correction', undoes_event_id: 'x1' };
    expect(canUndoEvents([created, change1, change2, undo2, undo1])).toBe(false);
  });
});

describe('listTrackedApplications', () => {
  it('assembles applications, newest change first, without extra queries per row', async () => {
    const jobs = {
      [jobA]: {
        id: jobA,
        title: 'Dev',
        company_name: null,
        original_url: 'https://x.test/a',
        is_active: false,
        owner_profile_id: null,
        target_company_id: 'c1',
        target_companies: { name: 'VTEX' },
      },
      [jobB]: {
        id: jobB,
        title: 'QA',
        company_name: 'Acme',
        original_url: 'https://x.test/b',
        is_active: true,
        owner_profile_id: profileId,
        target_company_id: null,
        target_companies: null,
      },
      [jobForeign]: {
        id: jobForeign,
        title: 'Hidden',
        company_name: 'Other',
        original_url: 'https://x.test/c',
        is_active: true,
        owner_profile_id: '99999999-9999-4999-8999-999999999999',
        target_company_id: null,
        target_companies: null,
      },
    };
    db.tables = {
      job_applications: [
        {
          ...application('a1', jobA),
          jobs: jobs[jobA],
          job_application_events: [event('e1', 'a1', 'created', '2026-12-02T00:00:00Z')],
        },
        {
          ...application('a2', jobB, 'interview'),
          jobs: jobs[jobB],
          // Embedded rows arrive in any order; the history is sorted by time in the server.
          job_application_events: [
            event('e3', 'a2', 'change', '2026-12-05T00:00:00Z'),
            event('e2', 'a2', 'created', '2026-12-01T00:00:00Z'),
          ],
        },
        { ...application('a3', jobForeign), jobs: jobs[jobForeign], job_application_events: [] },
      ],
      job_user_statuses: [
        { job_id: jobA, notes: 'nota', status: 'applied' },
        // The decision was undone ("Desfazer marcação de candidatura"): the application stays.
        { job_id: jobB, notes: null, status: 'new' },
      ],
      application_kits: [{ job_id: jobB }],
    };
    const result = await listTrackedApplications(profileId);
    expect(result.map((item) => item.jobId)).toEqual([jobB, jobA]);
    expect(result[0]).toMatchObject({
      stage: 'interview',
      notes: '',
      hasKit: true,
      decisionUndone: true,
      canUndo: true,
      lastChangedAt: '2026-12-05T00:00:00Z',
      job: { title: 'QA', companyName: 'Acme', isActive: true },
    });
    expect(result[1]).toMatchObject({
      notes: 'nota',
      hasKit: false,
      decisionUndone: false,
      canUndo: false,
      job: { companyName: 'VTEX', isActive: false },
    });
    expect(result[1].events).toHaveLength(1);
  });

  it('returns an empty list without applications', async () => {
    await expect(listTrackedApplications(profileId)).resolves.toEqual([]);
    await expect(getTrackedApplication(profileId, jobA)).resolves.toBeNull();
  });

  it('throws a generic error and never exposes database details', async () => {
    db.errors = { job_applications: { message: 'secret detail' } };
    const failure = await listTrackedApplications(profileId).catch((error) => error);
    expect(failure).toBeInstanceOf(ApplicationTrackingDataError);
    expect(failure.message).not.toContain('secret');
  });
});

describe('stage functions', () => {
  it('maps the rpc result', async () => {
    db.rpc.mockResolvedValue({ data: [{ outcome: 'changed', stage: 'offer' }], error: null });
    await expect(
      changeApplicationStage(profileId, jobA, 'offer', 'interview', request),
    ).resolves.toEqual({ outcome: 'changed', stage: 'offer' });
    expect(db.rpc).toHaveBeenCalledWith('change_job_application_stage', {
      p_profile_id: profileId,
      p_job_id: jobA,
      p_to_stage: 'offer',
      p_expected_stage: 'interview',
      p_request_id: request,
    });
    db.rpc.mockResolvedValue({
      data: [{ outcome: 'nothing_to_undo', stage: 'applied' }],
      error: null,
    });
    await expect(undoApplicationStage(profileId, jobA, 'applied', request)).resolves.toEqual({
      outcome: 'nothing_to_undo',
      stage: 'applied',
    });
  });

  it('turns rpc errors and unknown outcomes into controlled errors', async () => {
    db.rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    await expect(undoApplicationStage(profileId, jobA, 'applied', request)).rejects.toBeInstanceOf(
      ApplicationTrackingDataError,
    );
    db.rpc.mockResolvedValue({ data: [{ outcome: 'weird', stage: 'applied' }], error: null });
    await expect(
      changeApplicationStage(profileId, jobA, 'offer', 'applied', request),
    ).rejects.toBeInstanceOf(ApplicationTrackingDataError);
  });
});

describe('saveApplicationNotes', () => {
  it('stores empty notes as null and returns the stored text', async () => {
    db.tables = { job_user_statuses: [{ notes: null }] };
    await expect(saveApplicationNotes(profileId, jobA, '   ')).resolves.toBe('');
    expect(db.update).toHaveBeenCalledWith({ notes: null });
  });

  it('returns null when there is no decision row and rejects overlong notes', async () => {
    await expect(saveApplicationNotes(profileId, jobA, 'x')).resolves.toBeNull();
    await expect(saveApplicationNotes(profileId, jobA, 'x'.repeat(2001))).rejects.toBeInstanceOf(
      ApplicationTrackingDataError,
    );
  });
});
