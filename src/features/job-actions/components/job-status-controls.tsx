'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { Button } from '@feitoza-ui/core';
import { saveJobStatusAction } from '@/features/job-actions/actions';
import { initialJobStatusActionState } from '@/features/job-actions/action-state';
import { jobDecisionLabels } from '@/features/job-actions/status-presentation';

export function JobStatusControls({
  profileId,
  jobId,
  currentStatus = 'new',
}: {
  profileId: string;
  jobId: string;
  currentStatus?: string;
}) {
  const [state, action, pending] = useActionState(saveJobStatusAction, initialJobStatusActionState);
  const [pendingStatus, setPendingStatus] = useState<string | null>(null);
  const current = state.current ?? currentStatus;
  const labels = {
    saved: 'Salvar',
    ignored: 'Ignorar',
    applied: 'Candidatada',
    rejected: 'Não tenho interesse',
  } as const;
  const selectedLabels = {
    saved: '✓ Salva',
    ignored: 'Ignorada',
    applied: 'Candidatada',
    rejected: 'Não tenho interesse',
  } as const;
  const pendingLabels = {
    saved: 'Salvando…',
    ignored: 'Ignorando…',
    applied: 'Marcando candidatura…',
    rejected: 'Registrando…',
  } as const;
  return (
    <form action={action} className="mt-3">
      <input type="hidden" name="profileId" value={profileId} />
      <input type="hidden" name="jobId" value={jobId} />
      <h4 className="text-sm font-semibold">Sua decisão</h4>
      <p className="mt-1 text-sm" role="status">
        Estado atual: {jobDecisionLabels[current as keyof typeof jobDecisionLabels] ?? current}
      </p>
      <div className="mt-2 flex flex-wrap gap-2" aria-label="Sua decisão">
        {['saved', 'ignored', 'applied', 'rejected'].map((status) => (
          <Button
            key={status}
            type="submit"
            name="status"
            value={status}
            disabled={pending && pendingStatus === status}
            aria-pressed={current === status}
            variant={current === status ? 'primary' : 'secondary'}
            className="capitalize"
            onClick={() => setPendingStatus(status)}
          >
            {pending && pendingStatus === status
              ? pendingLabels[status as keyof typeof pendingLabels]
              : current === status
                ? selectedLabels[status as keyof typeof selectedLabels]
                : labels[status as keyof typeof labels]}
          </Button>
        ))}
      </div>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
        Candidatada inicia o acompanhamento. “Não tenho interesse” é triagem sua, não recusa da
        empresa.
      </p>
      {current === 'applied' && (
        <p className="mt-2 text-sm">
          <Link
            href={`/applications?profileId=${encodeURIComponent(profileId)}`}
            className="font-medium text-sky-700 underline underline-offset-4 dark:text-cyan-300"
          >
            Ver em Candidaturas
          </Link>
        </p>
      )}
      {pending && pendingStatus && (
        <p className="mt-1 text-sm" role="status">
          {pendingLabels[pendingStatus as keyof typeof pendingLabels]}
        </p>
      )}
      {state.status === 'success' && (
        <p className="mt-1 text-sm" role="status">
          {state.message}
        </p>
      )}
      {state.status === 'error' && (
        <p role="alert" className="mt-1 text-sm text-red-700 dark:text-red-300">
          {state.message}
        </p>
      )}
    </form>
  );
}
