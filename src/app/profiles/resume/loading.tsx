import { PageSkeleton } from '@/components/page-skeleton';

export default function ResumeLoading() {
  return (
    <PageSkeleton
      title="Currículo-base"
      description="Os fatos profissionais do perfil, no seu texto. É a base para as próximas etapas; nada é gerado ou enviado sem a sua confirmação."
      message="Carregando o currículo-base…"
      layout="form"
    />
  );
}
