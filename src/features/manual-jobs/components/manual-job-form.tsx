'use client';

import Link from 'next/link';
import { useActionState } from 'react';

import { Alert, Button, Input, Select, Textarea } from '@/components/feitoza-ui';
import { saveManualJobAction } from '@/features/manual-jobs/actions';
import { initialManualJobActionState } from '@/features/manual-jobs/action-state';
import { manualWorkModelLabels, manualWorkModels } from '@/features/manual-jobs/schema';
import { PendingLabel } from '@/components/pending-label';

export function ManualJobForm({ profileId }: { profileId: string }) {
  const [state, formAction, pending] = useActionState(
    saveManualJobAction,
    initialManualJobActionState,
  );
  const error = (field: string) => state.fieldErrors?.[field]?.[0];
  return (
    <form
      // A fresh form after each saved job; field values stay while there are errors to fix.
      key={state.status === 'success' ? state.jobId : 'draft'}
      action={formAction}
      className="grid gap-4 sm:grid-cols-2"
      noValidate
    >
      <input type="hidden" name="profileId" value={profileId} />
      <div className="sm:col-span-2">
        <Input
          id="manual-job-url"
          name="url"
          type="url"
          label="Link da vaga (anúncio oficial)"
          helperText="LinkedIn: linkedin.com/jobs/view/<número>. Indeed: link com jk=<código>. Outros sites: o link da página da vaga."
          errorMessage={error('url')}
          invalid={Boolean(error('url'))}
          fullWidth
          autoComplete="off"
        />
      </div>
      <div className="sm:col-span-2">
        <Input
          id="manual-job-post-url"
          name="postUrl"
          type="url"
          label="Link da publicação no LinkedIn (opcional)"
          helperText="Fica como referência. Sem o anúncio oficial, a vaga é salva como “Disponibilidade a confirmar”."
          errorMessage={error('postUrl')}
          invalid={Boolean(error('postUrl'))}
          fullWidth
          autoComplete="off"
        />
      </div>
      <Input
        id="manual-job-title"
        name="title"
        label="Cargo"
        errorMessage={error('title')}
        invalid={Boolean(error('title'))}
        required
        fullWidth
      />
      <Input
        id="manual-job-company"
        name="companyName"
        label="Empresa"
        errorMessage={error('companyName')}
        invalid={Boolean(error('companyName'))}
        required
        fullWidth
      />
      <Input
        id="manual-job-location"
        name="location"
        label="Localização (opcional)"
        helperText="Como aparece na vaga, por exemplo: São Paulo, Brasil."
        errorMessage={error('location')}
        invalid={Boolean(error('location'))}
        fullWidth
      />
      <Select
        id="manual-job-work-model"
        name="workModel"
        label="Modelo de trabalho (opcional)"
        defaultValue=""
        errorMessage={error('workModel')}
        fullWidth
      >
        <option value="">Não informado</option>
        {manualWorkModels.map((model) => (
          <option key={model} value={model}>
            {manualWorkModelLabels[model]}
          </option>
        ))}
      </Select>
      <div className="sm:col-span-2">
        <Textarea
          id="manual-job-description"
          name="description"
          label="Descrição da vaga"
          helperText="Cole o texto da vaga ou da publicação. Ele é usado no cálculo de compatibilidade."
          errorMessage={error('description')}
          invalid={Boolean(error('description'))}
          rows={10}
          required
          fullWidth
        />
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={pending}>
          <PendingLabel pending={pending} pendingText="Salvando vaga…">
            Salvar vaga
          </PendingLabel>
        </Button>
        {pending && (
          <span role="status" className="text-sm text-fg-muted">
            Salvando…
          </span>
        )}
      </div>
      {state.status === 'error' && state.message && (
        <Alert className="sm:col-span-2" variant="danger" title="Vaga não salva" role="alert">
          {state.message}
        </Alert>
      )}
      {state.status === 'success' && state.jobId && (
        <Alert className="sm:col-span-2" variant="success" title="Vaga salva" role="status">
          {state.message}{' '}
          <Link
            className="font-medium underline underline-offset-4"
            href={`/opportunities/${state.jobId}?profileId=${encodeURIComponent(state.profileId ?? profileId)}`}
          >
            Abrir oportunidade
          </Link>
        </Alert>
      )}
    </form>
  );
}
