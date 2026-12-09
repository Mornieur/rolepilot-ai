import { PageContainer, PageContent, PageHeader } from '@/components/page-layout';
import { EvaluationSkeleton } from '@/features/job-evaluation/components/evaluation-skeleton';

/** Arriving from another page: the header shows at once and only the results wait. */
export default function LoadingEvaluateJobs() {
  return (
    <PageContainer>
      <PageContent>
        <PageHeader
          title="Avaliar vagas"
          description="Priorize oportunidades compatíveis, registre sua decisão e use a análise manual do Gemini quando precisar."
        />
        <EvaluationSkeleton />
      </PageContent>
    </PageContainer>
  );
}
