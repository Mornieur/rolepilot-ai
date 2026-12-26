import type { Recommendation, Seniority, WorkModel } from '@/types/domain';

const labels: Record<Recommendation | Seniority | WorkModel, string> = {
  recommended: 'Recomendada',
  consider: 'Vale considerar',
  skipped: 'Descartada',
  junior: 'Júnior',
  mid: 'Pleno',
  senior: 'Sênior',
  staff: 'Staff / Principal',
  lead: 'Tech Lead',
  manager: 'Gerência',
  head: 'Head / Diretoria',
  remote: 'Remoto',
  hybrid: 'Híbrido',
  'on-site': 'Presencial',
};

export function formatLabel(value: Recommendation | Seniority | WorkModel) {
  return labels[value];
}
export function formatScore(score: number) {
  return `${score}%`;
}

const mediumDate = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'medium',
  timeZone: 'America/Sao_Paulo',
});

/** The day in São Paulo, on the server (UTC) as in the browser. */
export function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : mediumDate.format(date);
}

export function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}
