'use client';

import { Button, Card, Select, Surface } from '@feitoza-ui/core';
import type { CandidateProfile } from '@/types/domain';
import type { InsightPeriod } from '../periods';

export function InsightsClient({ children }: { children: React.ReactNode }) {
  return <Surface className="mx-auto max-w-6xl p-6">{children}</Surface>;
}

export function InsightsFilters({
  profiles,
  profileId,
  period,
  scope = 'all',
}: {
  profiles: CandidateProfile[];
  profileId?: string;
  period: InsightPeriod;
  scope?: 'all' | 'relevant';
}) {
  return (
    <form
      method="get"
      aria-label="Filtros da visão geral"
      className="mt-6 grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      <Select label="Perfil" name="profileId" defaultValue={profileId} fullWidth>
        {profiles.map((profile) => (
          <option key={profile.id} value={profile.id}>
            {profile.name}
          </option>
        ))}
      </Select>
      <Select label="Vagas analisadas" name="scope" defaultValue={scope} fullWidth>
        <option value="all">Todas coletadas</option>
        <option value="relevant">Compatíveis com o perfil</option>
      </Select>
      <Select label="Período" name="period" defaultValue={period} fullWidth>
        <option value="7d">Últimos 7 dias</option>
        <option value="30d">Últimos 30 dias</option>
        <option value="all">Todo o histórico</option>
      </Select>
      <Button type="submit">Atualizar visão geral</Button>
    </form>
  );
}

export function InsightsEmpty() {
  return <Card className="mt-6 p-5">Não há vagas coletadas neste período.</Card>;
}
