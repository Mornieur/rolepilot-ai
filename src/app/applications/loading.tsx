import { PageSkeleton } from '@/components/page-skeleton';

export default function ApplicationsLoading() {
  return (
    <PageSkeleton
      title="Candidaturas"
      description="Acompanhe cada candidatura que você enviou."
      message="Carregando as candidaturas…"
    />
  );
}
