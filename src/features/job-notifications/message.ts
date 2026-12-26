import type { TargetCompany, PersistedJob } from '@/types/domain';
import type { JobNotificationEvent } from '@/features/job-notifications/types';

const maxTelegramLength = 4096;
const priorityLabels = { excellent: 'Excelente', good: 'Boa', review: 'Revisar' } as const;
const compact = (value: string | null | undefined, max = 240) =>
  (value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

function rolePilotUrl(profileId: string, jobId: string) {
  const value = process.env.NEXT_PUBLIC_APP_URL;
  if (!value) return null;
  try {
    const url = new URL(`/opportunities/${encodeURIComponent(jobId)}`, value);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    url.searchParams.set('profileId', profileId);
    return url.toString();
  } catch {
    return null;
  }
}

export function formatTelegramJobNotification(
  event: JobNotificationEvent,
  job: PersistedJob,
  company: TargetCompany | null,
) {
  const lines = [
    'Nova vaga compatível',
    '',
    `Empresa: ${compact(company?.name, 160) || 'Empresa monitorada'}`,
    `Cargo: ${compact(job.title, 240) || 'Vaga sem título'}`,
    `Local: ${compact(job.location, 160) || 'Não informado'}`,
    `Pontuação: ${event.deterministicScore}/100`,
    `Prioridade: ${priorityLabels[event.priority]}`,
  ];
  // The app comes first: that is where the analysis, the research and the résumé are.
  const appUrl = rolePilotUrl(event.profileId, job.id);
  if (appUrl) lines.push('', 'Ver no RolePilot:', appUrl);
  lines.push('', 'Anúncio original:', compact(job.originalUrl, 1_500));
  return lines.join('\n').slice(0, maxTelegramLength);
}
