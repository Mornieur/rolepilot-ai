import { PageSkeleton } from '@/components/page-skeleton';

export default function ManualJobLoading() {
  return (
    <PageSkeleton
      title="Adicionar vaga"
      description="Registre uma vaga vista no LinkedIn, no Indeed ou em outro site. O RolePilot não acessa esses sites: copie o link e o texto da vaga."
      message="Carregando o formulário…"
      layout="form"
    />
  );
}
