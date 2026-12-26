'use client';

import Link from 'next/link';
import { isCollectableProvider, providerLabels } from '@/features/job-sources/provider-labels';
import { useActionState, useState } from 'react';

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
import {
  pendingSuggestions,
  SUGGESTIONS_VERIFIED_AT,
  type SuggestedCompany,
} from '@/features/companies/suggested-companies';
import type { CompanyPriority, JobSourceProvider, TargetCompany } from '@/types/domain';
import { useKeptForm } from '@/components/use-kept-form';
import { ConfirmDelete } from '@/components/confirm-delete';
import {
  Badge,
  Button,
  Checkbox,
  FeitozaLink,
  Input,
  Select,
  Surface,
} from '@/components/feitoza-ui';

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
    <main className="min-h-screen bg-canvas px-4 py-8 text-fg sm:px-8">
      <Surface className="mx-auto max-w-4xl p-5 sm:p-6">
        <Link
          href="/"
          className="text-sm rounded-sm font-medium text-link underline underline-offset-4 transition-colors duration-150 hover:text-primary-hover focus-ring"
        >
          Voltar ao início
        </Link>
        <header className="mt-6 border-b border-line pb-6">
          <p className="text-sm font-semibold tracking-[0.18em] text-link uppercase">
            RolePilot AI
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">Empresas monitoradas</h1>
          <p className="mt-2 max-w-2xl text-fg-muted">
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
        <SuggestedCompanies companies={companies} />
        <section className="mt-10" aria-labelledby="configured-companies">
          <h2 id="configured-companies" className="text-xl font-semibold">
            Empresas configuradas
          </h2>
          {companies.length === 0 ? (
            <p className="mt-3 rounded-lg border border-line bg-surface p-5 text-fg-muted">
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

function SuggestedCompanies({ companies }: { companies: TargetCompany[] }) {
  const suggestions = pendingSuggestions(companies);
  if (!suggestions.length) return null;
  const [year, month, day] = SUGGESTIONS_VERIFIED_AT.split('-');
  return (
    <section className="mt-10" aria-labelledby="suggested-companies">
      <h2 id="suggested-companies" className="text-xl font-semibold">
        Sugestões para front-end
      </h2>
      <p className="mt-1 text-sm text-fg-muted">
        Painéis públicos lidos em {`${day}/${month}/${year}`}; as vagas mudam. Ao adicionar, a
        empresa entra na próxima coleta. Você pode pausar ou excluir depois.
      </p>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {suggestions.map((suggestion) => (
          <SuggestionCard
            key={`${suggestion.provider}:${suggestion.boardIdentifier}`}
            suggestion={suggestion}
          />
        ))}
      </ul>
    </section>
  );
}

function SuggestionCard({ suggestion }: { suggestion: SuggestedCompany }) {
  const [state, formAction, pending] = useActionState(
    createTargetCompanyAction,
    initialCompanyActionState,
  );
  return (
    <li className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
      <div>
        <h3 className="font-semibold">{suggestion.name}</h3>
        <p className="mt-1 text-sm text-fg-muted">{providerLabels[suggestion.provider]}</p>
        <p className="mt-1 text-sm">{suggestion.evidence}</p>
      </div>
      <form action={formAction} className="mt-auto">
        <input type="hidden" name="name" value={suggestion.name} />
        <input type="hidden" name="provider" value={suggestion.provider} />
        <input type="hidden" name="boardIdentifier" value={suggestion.boardIdentifier} />
        <input type="hidden" name="careersUrl" value="" />
        <input type="hidden" name="priority" value="normal" />
        <input type="hidden" name="enabled" value="on" />
        <ActionMessage state={state} />
        <Button
          variant="secondary"
          size="sm"
          type="submit"
          loading={pending}
          aria-label={`Adicionar ${suggestion.name}`}
        >
          {pending ? 'Adicionando…' : 'Adicionar'}
        </Button>
      </form>
    </li>
  );
}

function CompanyCard({ company }: { company: TargetCompany }) {
  return (
    <article className="rounded-lg border border-line bg-surface p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">{company.name}</h3>
          <p className="mt-1 text-sm text-fg-muted">
            {providerLabels[company.provider]} · {company.boardIdentifier}
          </p>
        </div>
        <div className="flex gap-2">
          <StatusBadge enabled={company.enabled} />
          <PriorityBadge priority={company.priority} />
        </div>
      </div>
      {company.careersUrl && (
        <FeitozaLink
          href={company.careersUrl}
          external
          externalLabel="(abre em nova aba)"
          className="mt-3 inline-block text-sm"
        >
          URL de carreiras
        </FeitozaLink>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <MonitoringForm company={company} />
        {isCollectableProvider(company.provider) && company.enabled ? (
          <Link
            href={`/companies/${company.id}/jobs-preview`}
            className="rounded-md border border-primary-line px-3 py-2 text-sm font-semibold text-link transition-colors duration-150 hover:bg-primary-subtle active:bg-secondary-hover focus-ring"
          >
            Ver vagas
          </Link>
        ) : (
          <span className="text-sm text-fg-subtle">
            {company.provider === 'lever'
              ? 'A prévia para Lever estará disponível em uma fase futura.'
              : 'Ative o monitoramento para solicitar uma prévia manual.'}
          </span>
        )}
      </div>
      <details className="mt-4 border-t border-line pt-4">
        <summary className="cursor-pointer rounded-sm text-sm font-semibold hover:text-link focus-ring">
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
  const form = useKeptForm(state, formAction, { clearOnSuccess: !company });
  const values = company ?? emptyCompany;
  const boardHelp = boardHelpByProvider[provider];
  return (
    <form
      {...form}
      action={formAction}
      className="mt-4 grid gap-4 rounded-lg border border-line bg-surface p-5 sm:grid-cols-2"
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
      <Select
        name="provider"
        label="Provedor"
        errorMessage={state.fieldErrors?.provider?.[0]}
        invalid={Boolean(state.fieldErrors?.provider?.[0])}
        value={provider}
        onChange={(event) => {
          const value = event.target.value;
          if (value === 'greenhouse' || value === 'inhire' || value === 'lever') setProvider(value);
        }}
        fullWidth
      >
        {providers.map((option) => (
          <option key={option} value={option}>
            {providerLabels[option]}
          </option>
        ))}
      </Select>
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
      <Select name="priority" label="Prioridade" defaultValue={values.priority} fullWidth>
        {priorities.map((option) => (
          <option key={option} value={option}>
            {priorityLabels[option]}
          </option>
        ))}
      </Select>
      <Checkbox
        // Paused or resumed by the other button: start again from the saved value.
        key={String(values.enabled)}
        name="enabled"
        label="Monitorar esta empresa"
        defaultChecked={values.enabled}
        className="sm:col-span-2"
      />
      <div className="sm:col-span-2">
        <ActionMessage state={state} />
        <Button type="submit" loading={pending}>
          {pending ? 'Salvando…' : submitLabel}
        </Button>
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
      <Button variant="secondary" size="sm" type="submit" loading={pending}>
        {pending ? 'Atualizando…' : nextEnabled ? 'Ativar monitoramento' : 'Pausar monitoramento'}
      </Button>
    </form>
  );
}
function DeleteCompany({ id }: { id: string }) {
  const [state, formAction, pending] = useActionState(
    deleteTargetCompanyAction,
    initialCompanyActionState,
  );
  return (
    <ConfirmDelete
      id={id}
      label="Excluir empresa"
      title="Excluir esta empresa?"
      description="Também apaga as vagas desta empresa, com as decisões, notas, análises, currículos e candidaturas ligadas a elas. Para só parar de receber vagas, use “Pausar monitoramento”. Esta ação não pode ser desfeita."
      action={formAction}
      pending={pending}
      message={<ActionMessage state={state} />}
    />
  );
}
function StatusBadge({ enabled }: { enabled: boolean }) {
  return (
    <Badge variant={enabled ? 'success' : 'neutral'}>
      {enabled ? 'Monitoramento ativo' : 'Pausada'}
    </Badge>
  );
}
function PriorityBadge({ priority }: { priority: CompanyPriority }) {
  return (
    <Badge variant={priority === 'high' ? 'warning' : 'neutral'}>
      Prioridade {priorityLabels[priority]}
    </Badge>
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
  return (
    <Input
      name={name}
      label={label}
      helperText={hint}
      errorMessage={error}
      invalid={Boolean(error)}
      defaultValue={value}
      required={required}
      type={type}
      fullWidth
    />
  );
}
function ActionMessage({ state }: { state: CompanyActionState }) {
  return state.status === 'idle' ? null : (
    <p
      role="status"
      className={state.status === 'error' ? 'text-sm text-danger-fg' : 'text-sm text-success-fg'}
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
