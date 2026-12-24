import { PageSkeleton } from '@/components/page-skeleton';

export default function NotificationsLoading() {
  return (
    <PageSkeleton
      title="Notificações"
      description="Diagnóstico operacional administrativo da entrega Telegram."
      message="Carregando o diagnóstico de notificações…"
      withMetrics
    />
  );
}
