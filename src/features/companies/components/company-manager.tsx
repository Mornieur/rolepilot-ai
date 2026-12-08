'use client';

import Link from 'next/link';
import { isCollectableProvider, providerLabels } from '@/features/job-sources/provider-labels';
import { useActionState, useId, useState } from 'react';

import {
  createTargetCompanyAction,
  deleteTargetCompanyAction,
  setTargetCompanyEnabledAction,
  updateTargetCompanyAction,
} from '@/features/companies/actions';
import {
  initialCompanyActionState,
  type CompanyActionState,
} from '@/features/companies/action-state';
import type { CompanyPriority, JobSourceProvider, TargetCompany } from '@/types/domain';
import { Surface } from '@feitoza-ui/core';

const providers: JobSourceProvider[] = ['greenhouse', 'inhire', 'lever'];
const boardHelpByProvider: Record<JobSourceProvider, string> = {
  greenhouse:
    'Greenhouse: cole a URL do painel (job-boards.greenhouse.io/<identificador>) ou só o identificador.',
  inhire: 'InHire: cole a URL de carreiras (<tenant>.inhire.app) ou só o subdomínio.',
  lever: 'Lever: use o identificador em jobs.lever.co/<identificador>.',
};
const priorities: CompanyPriority[] = ['normal', 'high'];
const priorityLabels: Record<CompanyPriority, string> = { normal: 'Normal', high: 'Alta' };

export function CompanyManager({ companies }: { companies: TargetCompany[] }) {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:px-8">
      <Surface className="mx-auto max-w-4xl p-5 sm:p-6">
        <Link
          href="/"
          className="text-sm font-medium text-blue-700 underline underline-offset-4 focus:outline-none focus:ring-2 focus:ring-blue-300 dark:text-cyan-300 dark:focus:ring-cyan-400"
        >
          Voltar ao início
        </Link>
        <header className="mt-6 border-b border-slate-200 pb-6 dark:border-slate-700">
          <p className="text-sm font-semibold tracking-[0.18em] text-blue-700 uppercase dark:text-cyan-300">
            RolePilot AI
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">Empresas monitoradas</h1>
          <p className="mt-2 max-w-2xl text-slate-600 dark:text-slate-300">
            Configure painéis públicos do Greenhouse, da InHire ou do Lever. Empresas monitoradas do
            Greenhouse e da InHire entram na coleta agendada; Lever ainda não é coletado.
          </p>
        </header>
        <section className="mt-8" aria-labelledby="create-company">
          <h2 id="create-company" className="text-xl font-semibold">
            Adicionar empresa
          </h2>
          <CompanyForm action={createTargetCompanyAction} submitLabel="Configurar empresa" />
        </section>
        <section className="mt-10" aria-labelledby="configured-companies">
          <h2 id="configured-companies" className="text-xl font-semibold">
            Empresas configuradas
          </h2>
          {companies.length === 0 ? (
            <p className="mt-3 rounded-lg border border-slate-200 bg-white p-5 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
              Nenhuma empresa está configurada. Adicione uma empresa para fazer prévias e salvar
              vagas manualmente.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              {companies.map((company) => (
                <CompanyCard key={company.id} company={company} />
              ))}
            </div>
          )}
        </section>
      </Surface>
    </main>
  );
}

function CompanyCard({ company }: { company: TargetCompany }) {
  return (
    <article className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">{company.name}</h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {providerLabels[company.provider]} · {company.boardIdentifier}
          </p>
        </div>
        <div className="flex gap-2">
          <StatusBadge enabled={company.enabled} />
          <PriorityBadge priority={company.priority} />
        </div>
      </div>
      {company.careersUrl && (
        <a
          href={company.careersUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-block text-sm font-medium text-blue-700 underline underline-offset-4 dark:text-cyan-300"
        >
          URL de carreiras
        </a>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4 dark:border-slate-700">
        <MonitoringForm company={company} />
        {isCollectableProvider(company.provider) && company.enabled ? (
          <Link
            href={`/companies/${company.id}/jobs-preview`}
            className="rounded-md border border-blue-300 px-3 py-2 text-sm font-semibold text-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:border-cyan-700 dark:text-cyan-200 dark:focus:ring-cyan-900"
          >
            Ver vagas
          </Link>
        ) : (
          <span className="text-sm text-slate-500 dark:text-slate-400">
            {company.provider === 'lever'
              ? 'A prévia para Lever estará disponível em uma fase futura.'
              : 'Ative o monitoramento para solicitar uma prévia manual.'}
          </span>
        )}
      </div>
      <details className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-700">
        <summary className="cursor-pointer text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-300 dark:focus:ring-cyan-400">
          Editar configuração
        </summary>
        <CompanyForm
          action={updateTargetCompanyAction}
          submitLabel="Salvar alterações"
          company={company}
        />
        <DeleteCompany id={company.id} />
      </details>
    </article>
  );
}

function CompanyForm({
  action,
  submitLabel,
  company,
}: {
  action: (state: CompanyActionState, formData: FormData) => Promise<CompanyActionState>;
  submitLabel: string;
  company?: TargetCompany;
}) {
  const [state, formAction, pending] = useActionState(action, initialCompanyActionState);
  const [provider, setProvider] = useState<JobSourceProvider>(company?.provider ?? 'greenhouse');
  const values = company ?? emptyCompany;
  const boardHelp = boardHelpByProvider[provider];
  const formId = useId();
  return (
    <form
      action={formAction}
      className="mt-4 grid gap-4 rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900 sm:grid-cols-2"
      noValidate
    >
      {company && <input type="hidden" name="id" value={company.id} />}
      <TextField
        name="name"
        label="Nome da empresa"
        value={values.name}
        error={state.fieldErrors?.name?.[0]}
        required
      />
      <div>
        <label htmlFor={`company-provider-${formId}`} className="block text-sm font-medium">
          Provedor
        </label>
        <select
          id={`company-provider-${formId}`}
          name="provider"
          value={provider}
          onChange={(event) => {
            const value = event.target.value;
            if (value === 'greenhouse' || value === 'inhire' || value === 'lever')
              setProvider(value);
          }}
          className="mt-2 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-200 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-cyan-300 dark:focus:ring-cyan-900"
        >
          {providers.map((option) => (
            <option key={option} value={option}>
              {providerLabels[option]}
            </option>
          ))}
        </select>
        {state.fieldErrors?.provider?.[0] && (
          <p className="mt-1 text-sm text-red-700 dark:text-red-300">
            {state.fieldErrors.provider[0]}
          </p>
        )}
      </div>
      <TextField
        name="boardIdentifier"
        label="Identificador do painel"
        value={values.boardIdentifier}
        hint={boardHelp}
        error={state.fieldErrors?.boardIdentifier?.[0]}
        required
      />
      <TextField
        name="careersUrl"
        label="URL de carreiras (opcional)"
        value={values.careersUrl ?? ''}
        error={state.fieldErrors?.careersUrl?.[0]}
        type="url"
      />
      <div>
        <label htmlFor={`company-priority-${formId}`} className="block text-sm font-medium">
          Prioridade
        </label>
        <select
          id={`company-priority-${formId}`}
          name="priority"
          defaultValue={values.priority}
          className="mt-2 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-200 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-cyan-300 dark:focus:ring-cyan-900"
        >
          {priorities.map((option) => (
            <option key={option} value={option}>
              {priorityLabels[option]}
            </option>
          ))}
        </select>
      </div>
      <label className="mt-7 flex items-center gap-2 text-sm font-medium">
        <input
          name="enabled"
          type="checkbox"
          defaultChecked={values.enabled}
          className="size-4 rounded border-slate-300 text-blue-700 focus:ring-blue-300 dark:border-slate-600 dark:focus:ring-cyan-400"
        />
        Monitorar esta empresa
      </label>
      <div className="sm:col-span-2">
        <ActionMessage state={state} />
        <button
          type="submit"
          disabled={pending}
          className="mt-3 rounded-md bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white focus:outline-none focus:ring-2 focus:ring-blue-300 disabled:cursor-wait disabled:opacity-60"
        >
          {pending ? 'Salvando…' : submitLabel}
        </button>
      </div>
    </form>
  );
}

function MonitoringForm({ company }: { company: TargetCompany }) {
  const [state, formAction, pending] = useActionState(
    setTargetCompanyEnabledAction,
    initialCompanyActionState,
  );
  const nextEnabled = !company.enabled;
  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={company.id} />
      <input type="hidden" name="enabled" value={String(nextEnabled)} />
      <ActionMessage state={state} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-200 disabled:opacity-60 dark:border-slate-600 dark:focus:ring-cyan-900"
      >
        {pending ? 'Atualizando…' : nextEnabled ? 'Ativar monitoramento' : 'Pausar monitoramento'}
      </button>
    </form>
  );
}
function DeleteCompany({ id }: { id: string }) {
  const [state, formAction, pending] = useActionState(
    deleteTargetCompanyAction,
    initialCompanyActionState,
  );
  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (
          !window.confirm('Excluir esta configuração de empresa? Esta ação não pode ser desfeita.')
        )
          event.preventDefault();
      }}
      className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-700"
    >
      <input type="hidden" name="id" value={id} />
      <ActionMessage state={state} />
      <button
        type="submit"
        disabled={pending}
        className="mt-2 rounded-md border border-red-300 px-3 py-2 text-sm font-semibold text-red-800 focus:outline-none focus:ring-2 focus:ring-red-200 disabled:opacity-60 dark:border-red-800 dark:text-red-300 dark:focus:ring-red-800"
      >
        {pending ? 'Excluindo…' : 'Excluir empresa'}
      </button>
    </form>
  );
}
function StatusBadge({ enabled }: { enabled: boolean }) {
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${enabled ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200' : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-100'}`}
    >
      {enabled ? 'Monitoramento ativo' : 'Pausada'}
    </span>
  );
}
function PriorityBadge({ priority }: { priority: CompanyPriority }) {
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${priority === 'high' ? 'bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-100'}`}
    >
      Prioridade {priorityLabels[priority]}
    </span>
  );
}
function TextField({
  name,
  label,
  value,
  hint,
  error,
  required = false,
  type = 'text',
}: {
  name: string;
  label: string;
  value: string;
  hint?: string;
  error?: string;
  required?: boolean;
  type?: string;
}) {
  // The create form and every saved company render the same fields: keep their ids unique.
  const id = `company-${name}-${useId()}`;
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      {hint && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
      <input
        id={id}
        name={name}
        type={type}
        defaultValue={value}
        required={required}
        aria-describedby={error ? `${id}-error` : undefined}
        className="mt-2 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-200 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-cyan-300 dark:focus:ring-cyan-900"
      />
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
function ActionMessage({ state }: { state: CompanyActionState }) {
  return state.status === 'idle' ? null : (
    <p
      role="status"
      className={
        state.status === 'error'
          ? 'text-sm text-red-700 dark:text-red-300'
          : 'text-sm text-emerald-700 dark:text-emerald-300'
      }
    >
      {state.message}
    </p>
  );
}
const emptyCompany: Omit<TargetCompany, 'id' | 'createdAt' | 'updatedAt'> = {
  name: '',
  provider: 'greenhouse',
  boardIdentifier: '',
  careersUrl: undefined,
  enabled: true,
  priority: 'normal',
};
