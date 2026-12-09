import Link from 'next/link';

import { CompanyManager } from '@/features/companies/components/company-manager';
import { loadTargetCompanies } from '@/features/companies/server/load-companies';
import { getLatestCollectionRun } from '@/features/job-collection/server/collection-runs';
import { CollectionControl } from '@/features/job-collection/components/collection-control';
import { NotificationCandidatesSummary } from '@/features/job-notifications/components/notification-candidates-summary';
import { listRecentJobNotificationEvents } from '@/features/job-notifications/server/job-notification-events';
import { requirePageUser } from '@/features/auth/server/auth';
import { AdminRequired } from '@/components/admin-required';
import { SectionFailureNotice } from '@/components/section-failure';
import { loadSection } from '@/lib/diagnostics';

export const dynamic = 'force-dynamic';

export default async function CompaniesPage() {
  const user = await requirePageUser();
  if (user.role !== 'admin') return <AdminRequired title="Empresas monitoradas" />;
  // Admin page spanning every profile: these loaders keep the service role on purpose.
  // A failure is shown as a failure, never as "no run yet" or "no notifications".
  const [result, lastRun, notificationEvents] = await Promise.all([
    loadTargetCompanies(),
    loadSection('companies.latest_collection_run', () => getLatestCollectionRun()),
    loadSection('companies.recent_notification_events', () => listRecentJobNotificationEvents()),
  ]);
  if (result.error !== null)
    return (
      <main className="min-h-screen bg-canvas px-4 py-12 text-fg">
        <div className="mx-auto max-w-xl rounded-lg border border-danger-line bg-surface p-6">
          <h1 className="text-2xl font-semibold">Empresas monitoradas indisponíveis</h1>
          <p className="mt-3 text-fg-muted">{result.error}</p>
          <Link
            href="/"
            className="mt-5 inline-block font-medium text-link underline underline-offset-4"
          >
            Voltar ao início
          </Link>
        </div>
      </main>
    );
  return (
    <>
      <CompanyManager companies={result.companies} />
      <div className="mx-auto max-w-4xl px-4 pb-8 sm:px-8">
        {lastRun.ok ? (
          <CollectionControl lastRun={lastRun.data} />
        ) : (
          <SectionFailureNotice
            className="mt-6"
            failure={lastRun.failure}
            what="a última coleta"
            note="Isso não significa que nenhuma coleta rodou."
          />
        )}
        {notificationEvents.ok ? (
          <NotificationCandidatesSummary events={notificationEvents.data} />
        ) : (
          <SectionFailureNotice
            className="mt-6"
            failure={notificationEvents.failure}
            what="as notificações recentes"
            note="Isso não significa que não houve notificações."
          />
        )}
      </div>
    </>
  );
}
