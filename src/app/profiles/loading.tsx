import { PageSkeleton } from '@/components/page-skeleton';

export default function ProfilesLoading() {
  return (
    <PageSkeleton
      title="Perfis de candidatura"
      message="Carregando perfis de candidatura…"
      layout="form"
    />
  );
}
