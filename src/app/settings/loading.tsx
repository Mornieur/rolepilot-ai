import { PageSkeleton } from '@/components/page-skeleton';

export default function SettingsLoading() {
  return (
    <PageSkeleton
      title="Configurações"
      description="Escolha como o RolePilot avisa você sobre novas vagas."
      message="Carregando as configurações…"
      layout="form"
    />
  );
}
