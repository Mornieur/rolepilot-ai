import { Alert, EmptyState, Surface } from '@/components/feitoza-ui';
import { PageContainer, PageContent, PageHeader } from '@/components/page-layout';
import { selectAccessibleProfile } from '@/features/auth/policy';
import { requirePageUser } from '@/features/auth/server/auth';
import { InboxProfileSelector } from '@/features/opportunity-inbox/components/inbox-profile-selector';
import { loadCandidateProfiles } from '@/features/profiles/server/load-profiles';
import { ResumeEditor } from '@/features/resume/components/resume-editor';
import { getResume, type CandidateResume } from '@/features/resume/server/resumes';

export const dynamic = 'force-dynamic';

export default async function ResumePage({
  searchParams,
}: {
  searchParams: Promise<{ profileId?: string }>;
}) {
  const currentUser = await requirePageUser();
  const [params, profiles] = await Promise.all([searchParams, loadCandidateProfiles(currentUser)]);
  if (profiles.error || !profiles.profiles)
    return (
      <PageContainer>
        <Alert variant="danger" title="Perfis indisponíveis">
          {profiles.error ?? 'Tente novamente.'}
        </Alert>
      </PageContainer>
    );
  const profile = selectAccessibleProfile(profiles.profiles, params.profileId);
  let resume: CandidateResume | null = null;
  let loadError = params.profileId && !profile ? 'Perfil indisponível.' : null;
  if (profile)
    try {
      resume = await getResume(profile.id);
    } catch {
      loadError = 'O currículo não pôde ser carregado.';
    }
  return (
    <PageContainer>
      <PageContent>
        <PageHeader
          title="Currículo-base"
          description="Os fatos profissionais do perfil, no seu texto. É a base para as próximas etapas; nada é gerado ou enviado sem a sua confirmação."
        />
        {profiles.profiles.length ? (
          <Surface className="mt-6 p-5">
            <InboxProfileSelector
              profiles={profiles.profiles.map(({ id, name }) => ({ id, name }))}
              profileId={profile?.id}
              basePath="/profiles/resume"
            />
          </Surface>
        ) : (
          <EmptyState
            className="mt-6"
            title="Crie um perfil primeiro"
            description="O currículo-base pertence a um perfil."
          />
        )}
        {loadError && (
          <Alert className="mt-6" variant="danger" title="Currículo indisponível" role="alert">
            {loadError}
          </Alert>
        )}
        {profile && !loadError && (
          <Surface className="mt-6 p-5">
            <p className="mb-4 text-sm text-slate-600 dark:text-slate-300">
              {resume
                ? `Última versão salva em ${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(new Date(resume.updatedAt))}.`
                : `Nenhum currículo salvo para ${profile.name}.`}
            </p>
            <ResumeEditor
              key={profile.id}
              profileId={profile.id}
              profileName={profile.name}
              saved={
                resume
                  ? { content: resume.content, source: resume.source, updatedAt: resume.updatedAt }
                  : null
              }
            />
          </Surface>
        )}
      </PageContent>
    </PageContainer>
  );
}
