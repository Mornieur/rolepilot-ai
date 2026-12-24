import { PageSkeleton } from '@/components/page-skeleton';

export default function MatchingLoading() {
  return (
    <PageSkeleton title="Diagnóstico do matching" message="Carregando o diagnóstico…" withMetrics />
  );
}
