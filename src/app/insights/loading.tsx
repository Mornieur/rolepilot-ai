import { PageSkeleton } from '@/components/page-skeleton';

export default function InsightsLoading() {
  return (
    <PageSkeleton
      title="Visão geral das vagas coletadas"
      description="Visão descritiva das vagas coletadas e das suas decisões explícitas; não representa todo o mercado."
      message="Carregando a visão geral…"
      withMetrics
    />
  );
}
