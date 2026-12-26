import { beforeEach, describe, expect, it, vi } from 'vitest';

const deps = vi.hoisted(() => ({
  list: vi.fn(),
  claim: vi.fn(),
  job: vi.fn(),
  company: vi.fn(),
  send: vi.fn(),
  delivered: vi.fn(),
  skipped: vi.fn(),
  failed: vi.fn(),
  recipient: vi.fn(),
  decision: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('@/features/job-notifications/server/job-notification-events', () => ({
  listPendingJobNotificationEvents: deps.list,
  claimJobNotificationEventDelivery: deps.claim,
  markJobNotificationEventDelivered: deps.delivered,
  markJobNotificationEventSkipped: deps.skipped,
  recordJobNotificationEventFailure: deps.failed,
}));
vi.mock('@/features/job-actions/server/job-statuses', () => ({ getStatus: deps.decision }));
vi.mock('@/features/telegram-link/server/links', () => ({
  resolveTelegramRecipient: deps.recipient,
}));
vi.mock('@/features/jobs/server/persisted-jobs', () => ({ getPersistedJobById: deps.job }));
vi.mock('@/features/companies/server/target-companies', () => ({
  getTargetCompanyById: deps.company,
}));
vi.mock('@/features/job-notifications/telegram', () => ({
  TelegramDeliveryError: class TelegramDeliveryError extends Error {
    classification = 'timeout';
  },
  sendTelegramMessage: deps.send,
}));
import {
  deliverPendingNotifications,
  notificationDeliveryBatchLimit,
} from './deliver-pending-notifications';

const event = {
  id: 'event-1',
  jobId: 'job-1',
  eventType: 'new_eligible_job',
  attemptCount: 0,
  profileId: 'profile-1',
  deterministicScore: 80,
  priority: 'excellent',
  status: 'pending',
  createdAt: '2026-12-10T10:00:00.000Z',
};
const linkedAt = '2026-12-09T10:00:00.000Z';
const job = {
  id: 'job-1',
  isActive: true,
  targetCompanyId: 'company-1',
  title: 'Engineer',
  originalUrl: 'https://example.test',
  location: null,
};
describe('deliverPendingNotifications', () => {
  beforeEach(() => {
    deps.list.mockReset().mockResolvedValue([event]);
    deps.job.mockReset().mockResolvedValue(job);
    deps.claim.mockReset().mockImplementation(async (candidate) => ({
      ...candidate,
      attemptCount: candidate.attemptCount + 1,
    }));
    deps.company.mockReset().mockResolvedValue({ name: 'Acme' });
    deps.send.mockReset().mockResolvedValue(undefined);
    deps.delivered.mockReset().mockResolvedValue(undefined);
    deps.skipped.mockReset().mockResolvedValue(undefined);
    deps.failed.mockReset().mockResolvedValue(undefined);
    deps.decision.mockReset().mockResolvedValue({ status: 'new', notes: null });
    deps.recipient.mockReset().mockResolvedValue({ chatId: '555', linkedAt });
  });
  it('delivers one pending event and records it', async () => {
    await expect(deliverPendingNotifications()).resolves.toEqual({
      attempted: 1,
      delivered: 1,
      failed: 0,
      skipped: 0,
    });
    expect(deps.delivered).toHaveBeenCalledWith(expect.objectContaining({ attemptCount: 1 }));
  });
  it('isolates a failure and proceeds to the next event', async () => {
    deps.list.mockResolvedValue([event, { ...event, id: 'event-2', jobId: 'job-2' }]);
    deps.job.mockResolvedValue({ ...job, id: 'job-2' });
    deps.send.mockRejectedValueOnce(new Error('down'));
    await expect(deliverPendingNotifications()).resolves.toMatchObject({
      attempted: 2,
      delivered: 1,
      failed: 1,
    });
    expect(deps.failed).toHaveBeenCalledWith(
      expect.objectContaining({ attemptCount: 1 }),
      'persistence_failure',
    );
  });
  it('does not call Telegram when there are no pending events', async () => {
    deps.list.mockResolvedValue([]);
    await deliverPendingNotifications();
    expect(deps.send).not.toHaveBeenCalled();
  });
  it('defensively skips an event that is already delivered', async () => {
    deps.list.mockResolvedValue([{ ...event, status: 'delivered' }]);
    await expect(deliverPendingNotifications()).resolves.toMatchObject({
      skipped: 1,
      attempted: 0,
    });
    expect(deps.send).not.toHaveBeenCalled();
  });
  it('terminally skips a missing job without sending Telegram', async () => {
    deps.job.mockResolvedValue(null);
    await expect(deliverPendingNotifications()).resolves.toEqual({
      attempted: 0,
      delivered: 0,
      failed: 0,
      skipped: 1,
    });
    expect(deps.skipped).toHaveBeenCalledWith(expect.objectContaining({ attemptCount: 1 }));
    expect(deps.send).not.toHaveBeenCalled();
  });
  it('terminally skips an inactive job after claiming its lease', async () => {
    deps.job.mockResolvedValue({ ...job, isActive: false });
    await expect(deliverPendingNotifications()).resolves.toMatchObject({
      attempted: 0,
      delivered: 0,
      failed: 0,
      skipped: 1,
    });
    expect(deps.claim).toHaveBeenCalledWith(event);
    expect(deps.skipped).toHaveBeenCalledWith(expect.objectContaining({ attemptCount: 1 }));
    expect(deps.send).not.toHaveBeenCalled();
  });
  it('keeps an inactive event retryable when its terminal update cannot persist', async () => {
    deps.job.mockResolvedValue({ ...job, isActive: false });
    deps.skipped.mockRejectedValueOnce(new Error('database unavailable'));
    await expect(deliverPendingNotifications()).resolves.toMatchObject({
      attempted: 0,
      delivered: 0,
      failed: 1,
      skipped: 0,
    });
    expect(deps.failed).toHaveBeenCalledWith(
      expect.objectContaining({ attemptCount: 1 }),
      'persistence_failure',
    );
    expect(deps.send).not.toHaveBeenCalled();
  });
  it('is idempotent after an undeliverable event is terminally skipped', async () => {
    deps.job.mockResolvedValue({ ...job, isActive: false });
    deps.list.mockResolvedValueOnce([event]).mockResolvedValueOnce([]);
    await deliverPendingNotifications();
    await deliverPendingNotifications();
    expect(deps.skipped).toHaveBeenCalledTimes(1);
    expect(deps.claim).toHaveBeenCalledTimes(1);
    expect(deps.send).not.toHaveBeenCalled();
  });
  it('lets a later valid batch advance after twenty undeliverable events', async () => {
    const blocked = Array.from({ length: notificationDeliveryBatchLimit }, (_, index) => ({
      ...event,
      id: `event-blocked-${index}`,
      jobId: `job-blocked-${index}`,
    }));
    const later = { ...event, id: 'event-later', jobId: 'job-later' };
    deps.list.mockResolvedValueOnce(blocked).mockResolvedValueOnce([later]);
    deps.job.mockImplementation(async (jobId) =>
      jobId === 'job-later' ? { ...job, id: jobId } : { ...job, id: jobId, isActive: false },
    );
    await expect(deliverPendingNotifications()).resolves.toMatchObject({
      skipped: notificationDeliveryBatchLimit,
      delivered: 0,
    });
    await expect(deliverPendingNotifications()).resolves.toMatchObject({
      delivered: 1,
      skipped: 0,
    });
    expect(deps.skipped).toHaveBeenCalledTimes(notificationDeliveryBatchLimit);
    expect(deps.send).toHaveBeenCalledTimes(1);
  });
  it('records a final failure from the third attempt without blocking later events', async () => {
    const finalAttempt = { ...event, id: 'event-final', attemptCount: 2 };
    deps.list.mockResolvedValue([finalAttempt, { ...event, id: 'event-next', jobId: 'job-2' }]);
    deps.job.mockResolvedValue({ ...job, id: 'job-2' });
    deps.send.mockRejectedValueOnce(new Error('down'));
    await expect(deliverPendingNotifications()).resolves.toMatchObject({ failed: 1, delivered: 1 });
    expect(deps.failed).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'event-final', attemptCount: 3 }),
      'persistence_failure',
    );
  });
  it('records persistence failure after a successful Telegram response', async () => {
    deps.delivered.mockRejectedValueOnce(new Error('database unavailable'));
    await expect(deliverPendingNotifications()).resolves.toMatchObject({ failed: 1, delivered: 0 });
    expect(deps.failed).toHaveBeenCalledWith(
      expect.objectContaining({ attemptCount: 1 }),
      'persistence_failure',
    );
  });
  it('uses the conservative batch limit', async () => {
    await deliverPendingNotifications();
    expect(deps.list).toHaveBeenCalledWith(notificationDeliveryBatchLimit);
  });
  it('does not send when another worker has already claimed the event', async () => {
    deps.claim.mockResolvedValue(null);
    await expect(deliverPendingNotifications()).resolves.toMatchObject({
      attempted: 0,
      skipped: 1,
    });
    expect(deps.send).not.toHaveBeenCalled();
  });

  it('sends to the chat of the profile owner, never to a global chat', async () => {
    process.env.TELEGRAM_CHAT_ID = 'global-chat';
    await deliverPendingNotifications();
    delete process.env.TELEGRAM_CHAT_ID;
    expect(deps.recipient).toHaveBeenCalledWith('profile-1');
    expect(deps.send).toHaveBeenCalledWith(expect.objectContaining({ chatId: '555' }));
  });
  it('routes events of different accounts and profiles to their own chats', async () => {
    const chats: Record<string, { chatId: string; linkedAt: string }> = {
      'profile-a1': { chatId: '111', linkedAt },
      'profile-a2': { chatId: '111', linkedAt },
      'profile-b1': { chatId: '222', linkedAt },
    };
    deps.recipient.mockImplementation(async (profileId: string) => chats[profileId] ?? null);
    deps.list.mockResolvedValue(
      ['profile-a1', 'profile-a2', 'profile-b1'].map((profileId, index) => ({
        ...event,
        id: `event-${profileId}`,
        jobId: `job-${index}`,
        profileId,
      })),
    );
    deps.job.mockImplementation(async (jobId: string) => ({ ...job, id: jobId }));
    await expect(deliverPendingNotifications()).resolves.toMatchObject({ delivered: 3 });
    expect(deps.send.mock.calls.map(([message]) => message.chatId)).toEqual(['111', '111', '222']);
  });
  it('skips, without sending, a profile without an owner or an owner without a link', async () => {
    deps.recipient.mockResolvedValue(null);
    await expect(deliverPendingNotifications()).resolves.toEqual({
      attempted: 0,
      delivered: 0,
      failed: 0,
      skipped: 1,
    });
    expect(deps.skipped).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'event-1' }),
      'recipient_not_linked',
    );
    expect(deps.send).not.toHaveBeenCalled();
  });
  it('does not deliver after the account unlinks between attempts', async () => {
    deps.list.mockResolvedValue([{ ...event, attemptCount: 1 }]);
    deps.recipient.mockResolvedValue(null);
    await deliverPendingNotifications();
    expect(deps.skipped).toHaveBeenCalledWith(expect.anything(), 'recipient_not_linked');
    expect(deps.send).not.toHaveBeenCalled();
  });
  it('skips an event created before the current link', async () => {
    deps.recipient.mockResolvedValue({ chatId: '555', linkedAt: '2026-12-11T00:00:00.000Z' });
    await expect(deliverPendingNotifications()).resolves.toMatchObject({
      skipped: 1,
      delivered: 0,
    });
    expect(deps.skipped).toHaveBeenCalledWith(expect.anything(), 'created_before_link');
    expect(deps.send).not.toHaveBeenCalled();
  });
  it('keeps a Telegram failure retryable for the same recipient', async () => {
    deps.send.mockRejectedValueOnce(new Error('down'));
    await deliverPendingNotifications();
    expect(deps.failed).toHaveBeenCalledWith(expect.anything(), 'persistence_failure');
    expect(deps.skipped).not.toHaveBeenCalled();
    expect(deps.delivered).not.toHaveBeenCalled();
  });
  it('treats a failure resolving the recipient as retryable, not terminal', async () => {
    deps.recipient.mockRejectedValueOnce(new Error('database unavailable'));
    await expect(deliverPendingNotifications()).resolves.toMatchObject({ failed: 1, skipped: 0 });
    expect(deps.skipped).not.toHaveBeenCalled();
    expect(deps.send).not.toHaveBeenCalled();
  });
  it.each(['ignored', 'rejected', 'applied'])(
    'does not alert about a job already %s',
    async (status) => {
      deps.decision.mockResolvedValue({ status, notes: null });
      await expect(deliverPendingNotifications()).resolves.toMatchObject({
        skipped: 1,
        attempted: 0,
      });
      expect(deps.send).not.toHaveBeenCalled();
    },
  );
  it('still alerts when the job is only saved or the decision cannot be read', async () => {
    deps.decision.mockResolvedValueOnce({ status: 'saved', notes: null });
    await deliverPendingNotifications();
    deps.decision.mockRejectedValueOnce(new Error('down'));
    await deliverPendingNotifications();
    expect(deps.send).toHaveBeenCalledTimes(2);
  });
  it('still skips a closed job before resolving any recipient', async () => {
    deps.job.mockResolvedValue({ ...job, isActive: false });
    await deliverPendingNotifications();
    expect(deps.skipped).toHaveBeenCalledWith(expect.objectContaining({ attemptCount: 1 }));
    expect(deps.recipient).not.toHaveBeenCalled();
  });
});
