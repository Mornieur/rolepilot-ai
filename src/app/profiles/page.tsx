import { ProfileManager } from '@/features/profiles/components/profile-manager';
import { loadCandidateProfiles } from '@/features/profiles/server/load-profiles';
import { Alert } from '@/components/feitoza-ui';
import { PageContainer, PageContent, PageHeader } from '@/components/page-layout';
import { requirePageUser } from '@/features/auth/server/auth';

export const dynamic = 'force-dynamic';

export default async function ProfilesPage() {
  const result = await loadCandidateProfiles(await requirePageUser());
  if (result.error !== null)
    return (
      <PageContainer>
        <PageContent>
          <PageHeader title="Perfis de candidatura" />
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
  return <ProfileManager profiles={result.profiles} />;
}
