import 'server-only';

import { resolveTelegramRecipient } from '@/features/telegram-link/server/links';
import { getTargetCompanyById } from '@/features/companies/server/target-companies';
import { getStatus } from '@/features/job-actions/server/job-statuses';
import { getPersistedJobById } from '@/features/jobs/server/persisted-jobs';
import { formatTelegramJobNotification } from '@/features/job-notifications/message';
import { TelegramDeliveryError, sendTelegramMessage } from '@/features/job-notifications/telegram';
import {
  claimJobNotificationEventDelivery,
  listPendingJobNotificationEvents,
  markJobNotificationEventDelivered,
  markJobNotificationEventSkipped,
  recordJobNotificationEventFailure,
} from '@/features/job-notifications/server/job-notification-events';

export const notificationDeliveryBatchLimit = 20;
export type NotificationDeliveryResult = {
  attempted: number;
  delivered: number;
  failed: number;
  /** Includes closed jobs and events without a recipient (profile unowned/unlinked, or created before the link). */
  skipped: number;
};

export async function deliverPendingNotifications(): Promise<NotificationDeliveryResult> {
  const result: NotificationDeliveryResult = { attempted: 0, delivered: 0, failed: 0, skipped: 0 };
  const events = await listPendingJobNotificationEvents(notificationDeliveryBatchLimit);
  for (const event of events) {
    if (event.eventType !== 'new_eligible_job' || event.status !== 'pending') {
      result.skipped += 1;
      continue;
    }
    const claimed = await claimJobNotificationEventDelivery(event);
    if (!claimed) {
      result.skipped += 1;
      continue;
    }

    let job;
    try {
      // Re-read after the lease is acquired so a job that closes while a
      // worker is waiting cannot be delivered by that worker.
      job = await getPersistedJobById(claimed.jobId);
      if (!job || !job.isActive) {
        await markJobNotificationEventSkipped(claimed);
        result.skipped += 1;
        continue;
      }

      // The recipient is the chat linked by the profile owner; there is no global fallback.
      const recipient = await resolveTelegramRecipient(claimed.profileId);
      if (!recipient) {
        await markJobNotificationEventSkipped(claimed, 'recipient_not_linked');
        result.skipped += 1;
        continue;
      }
      // An event created before the (re)link must not flood the new chat with old jobs.
      if (Date.parse(claimed.createdAt) < Date.parse(recipient.linkedAt)) {
        await markJobNotificationEventSkipped(claimed, 'created_before_link');
        result.skipped += 1;
        continue;
      }

      // Already decided in the app: an alert would only repeat what the person has seen. When the
      // decision cannot be read, the alert goes out.
      const decision = await getStatus(claimed.profileId, claimed.jobId).catch(() => null);
      if (decision && ['applied', 'ignored', 'rejected'].includes(decision.status)) {
        await markJobNotificationEventSkipped(claimed);
        result.skipped += 1;
        continue;
      }

      result.attempted += 1;
      const company = job.targetCompanyId
        ? await getTargetCompanyById(job.targetCompanyId).catch(() => null)
        : null;
      await sendTelegramMessage({
        chatId: recipient.chatId,
        text: formatTelegramJobNotification(claimed, job, company),
      });
      await markJobNotificationEventDelivered(claimed);
      result.delivered += 1;
    } catch (error) {
      const classification =
        error instanceof TelegramDeliveryError ? error.classification : 'persistence_failure';
      try {
        await recordJobNotificationEventFailure(claimed, classification);
      } catch {
        // The event remains pending when attempt persistence is unavailable.
      }
      result.failed += 1;
    }
  }
  return result;
}
