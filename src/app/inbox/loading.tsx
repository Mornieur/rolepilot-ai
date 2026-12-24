import { PageSkeleton } from '@/components/page-skeleton';

export default function InboxLoading() {
  return (
    <PageSkeleton
      title="Caixa de oportunidades"
      description="Vagas atuais e compatíveis que merecem sua atenção agora."
      message="Carregando a Caixa de oportunidades…"
      withMetrics
    />
  );
}
