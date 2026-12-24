import { PageSkeleton } from '@/components/page-skeleton';

export default function JobsLoading() {
  return (
    <PageSkeleton
      title="Vagas coletadas"
      description="Estas são todas as vagas coletadas das fontes monitoradas. Use Avaliar vagas para encontrar as mais compatíveis com um perfil."
      message="Carregando as vagas coletadas…"
    />
  );
}
