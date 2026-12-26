import { PageContainer, PageContent, PageHeader } from '@/components/page-layout';
import { EvaluationSkeleton } from '@/features/job-evaluation/components/evaluation-skeleton';

/** Arriving from another page: the header shows at once and only the results wait. */
export default function LoadingEvaluateJobs() {
  return (
    <PageContainer>
      <PageContent>
        <PageHeader
          title="Avaliar vagas"
          description="Escolha um perfil para ver as vagas que combinam com ele, da maior nota para a menor."
        />
        <EvaluationSkeleton />
      </PageContent>
    </PageContainer>
  );
}
