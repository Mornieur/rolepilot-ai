import Link from 'next/link';

import { Badge, Card, EmptyState } from '@/components/feitoza-ui';
import { evaluateJob } from '@/features/job-evaluation/evaluate';
import { isPostOnlyJob, postReferenceUrl } from '@/features/manual-jobs/linkedin';
import type { CandidateProfile, ManualJobPlatform, PersistedJob } from '@/types/domain';

export const manualPlatformLabels: Record<ManualJobPlatform, string> = {
  linkedin: 'LinkedIn',
  indeed: 'Indeed',
  other: 'Outro site',
};

export function ManualJobList({
  profile,
  jobs,
}: {
  profile: CandidateProfile;
  jobs: PersistedJob[];
}) {
  if (!jobs.length)
    return (
      <EmptyState
        title="Nenhuma vaga adicionada"
        description="As vagas que você salvar aqui entram na avaliação e, se compatíveis, na Caixa."
      />
    );
  return (
    <ul className="grid gap-3" aria-label="Vagas adicionadas manualmente">
      {jobs.map((job) => {
        const evaluation = evaluateJob(profile, job);
        const postOnly = isPostOnlyJob(job);
        const postUrl = postOnly ? null : postReferenceUrl(job.descriptionText);
        return (
          <li key={job.id}>
            <Card className="p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="info">
                  {job.sourcePlatform ? manualPlatformLabels[job.sourcePlatform] : 'Manual'}
                </Badge>
                {postOnly && <Badge variant="warning">Disponibilidade a confirmar</Badge>}
                <Badge variant={evaluation.eligible ? 'success' : 'neutral'}>
                  {evaluation.eligible
                    ? `Compatível · ${evaluation.score}`
                    : 'Fora dos critérios do perfil'}
                </Badge>
              </div>
              <h3 className="mt-2 font-semibold">{job.title}</h3>
              <p className="text-sm text-fg-muted">
                {job.companyName ?? 'Empresa não informada'}
                {job.location ? ` · ${job.location}` : ''}
              </p>
              <div className="mt-3 flex flex-wrap gap-4 text-sm">
                <Link
                  className="font-medium text-link underline underline-offset-4"
                  href={`/opportunities/${job.id}?profileId=${encodeURIComponent(profile.id)}`}
                >
                  Abrir oportunidade
                </Link>
                <a
                  className="font-medium text-link underline underline-offset-4"
                  href={job.originalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {postOnly ? 'Publicação no LinkedIn' : 'Vaga original'}
                  <span className="sr-only"> (abre em nova aba)</span>
                </a>
                {postUrl && (
                  <a
                    className="font-medium text-link underline underline-offset-4"
                    href={postUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Publicação de referência
                    <span className="sr-only"> (abre em nova aba)</span>
                  </a>
                )}
              </div>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
