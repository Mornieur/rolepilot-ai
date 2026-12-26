import { Alert } from '@/components/feitoza-ui';
import { PageContainer, PageContent, PageHeader } from '@/components/page-layout';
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
      <PageContainer>
        <PageContent>
          <PageHeader title="Empresas monitoradas" />
          <Alert
            className="mt-6"
            variant="danger"
            title="Não foi possível abrir esta página"
            role="alert"
          >
            {result.error}
          </Alert>
        </PageContent>
      </PageContainer>
    );
  return (
    <CompanyManager companies={result.companies}>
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
    </CompanyManager>
  );
}
