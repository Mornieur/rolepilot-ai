'use client';

import { startTransition, useActionState, useId, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';

import {
  createCandidateProfileAction,
  deleteCandidateProfileAction,
  updateCandidateProfileAction,
} from '@/features/profiles/actions';
import {
  initialProfileActionState,
  initialProfileImpactState,
  type ProfileActionState,
  type ProfileImpactState,
} from '@/features/profiles/action-state';
import { previewProfileImpactAction } from '@/features/profiles/impact-actions';
import { canDeleteCandidateProfile } from '@/features/profiles/profile-policy';
import {
  matchingDefaults,
  seniorities,
  type CandidateProfile,
  type Seniority,
  type WorkModel,
} from '@/types/domain';
import { Surface } from '@feitoza-ui/core';
import { PendingLabel } from '@/components/pending-label';

type ProfileManagerProps = { profiles: CandidateProfile[] };
const seniorityOptions: Seniority[] = [...seniorities];
const workModelOptions: WorkModel[] = ['remote', 'hybrid', 'on-site'];
const optionLabels: Record<string, string> = {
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

export function ProfileManager({ profiles }: ProfileManagerProps) {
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
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">Perfis de candidatura</h1>
          <p className="mt-2 max-w-2xl text-fg-muted">
            Os perfis de candidatura definem quais vagas interessam a você. Nos campos de lista,
            separe os itens por vírgula.
          </p>
        </header>
        <section className="mt-8" aria-labelledby="create-profile">
          <h2 id="create-profile" className="text-xl font-semibold">
            Criar perfil de candidatura
          </h2>
          <ProfileForm action={createCandidateProfileAction} submitLabel="Criar perfil" />
        </section>
        <section className="mt-10" aria-labelledby="saved-profiles">
          <h2 id="saved-profiles" className="text-xl font-semibold">
            Perfis de candidatura salvos
          </h2>
          {profiles.length === 0 ? (
            <p className="mt-3 rounded-lg border border-line bg-surface p-5 text-fg-muted">
              Nenhum perfil de candidatura ainda. Crie o primeiro acima para ver vagas na Visão
              geral.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              {profiles.map((profile) => (
                <ProfileCard key={profile.id} profile={profile} totalProfiles={profiles.length} />
              ))}
            </div>
          )}
        </section>
      </Surface>
    </main>
  );
}

function ProfileCard({
  profile,
  totalProfiles,
}: {
  profile: CandidateProfile;
  totalProfiles: number;
}) {
  return (
    <article className="rounded-lg border border-line bg-surface p-5 shadow-sm">
      <details>
        <summary className="cursor-pointer rounded-sm text-lg font-semibold hover:text-link focus-ring">
          {profile.name}
        </summary>
        <div className="mt-5">
          <ProfileForm
            action={updateCandidateProfileAction}
            submitLabel="Salvar alterações"
            profile={profile}
          />
          <DeleteProfile id={profile.id} disabled={!canDeleteCandidateProfile(totalProfiles)} />
        </div>
      </details>
    </article>
  );
}

function ProfileForm({
  action,
  submitLabel,
  profile,
}: {
  action: (state: ProfileActionState, formData: FormData) => Promise<ProfileActionState>;
  submitLabel: string;
  profile?: CandidateProfile;
}) {
  const [state, formAction, pending] = useActionState(action, initialProfileActionState);
  const [preview, previewAction, previewPending] = useActionState(
    previewProfileImpactAction,
    initialProfileImpactState,
  );
  const formRef = useRef<HTMLFormElement>(null);
  // Set when a field changes after the last "Ver impacto": the result no longer matches the form.
  const [previewStale, setPreviewStale] = useState(false);
  const seniorityHintId = useId();
  const values = { ...emptyProfile, ...matchingDefaults, ...profile };
  const errors = state.fieldErrors ?? preview.fieldErrors;
  return (
    <form
      ref={formRef}
      action={formAction}
      onChange={() => setPreviewStale(true)}
      className="mt-4 grid gap-6 rounded-lg border border-line bg-surface p-5"
      noValidate
    >
      {profile && <input type="hidden" name="id" value={profile.id} />}
      <TextField
        name="name"
        label="Nome do perfil"
        value={values.name}
        error={errors?.name?.[0]}
        required
      />
      <FilterGroup
        title="Obrigatório"
        description="Uma vaga que não atende a estes critérios é descartada."
      >
        <TextField
          name="desiredRoles"
          label="Cargos desejados"
          value={values.desiredRoles.join(', ')}
          error={errors?.desiredRoles?.[0]}
          hint="Exemplo: Frontend Engineer, React Engineer"
          required
        />
        <TextField
          name="requiredSkills"
          label="Competências obrigatórias"
          value={values.requiredSkills.join(', ')}
          error={errors?.requiredSkills?.[0]}
          required
        />
        <TextField
          name="requiredCoveragePercent"
          label="Cobertura mínima das competências obrigatórias (%)"
          value={String(values.requiredCoveragePercent)}
          error={errors?.requiredCoveragePercent?.[0]}
          hint="De 0 a 100. Com 50, a vaga precisa citar ao menos metade delas."
          type="number"
        />
        <CheckGroup
          name="acceptedWorkModels"
          label="Modelos de trabalho aceitos"
          options={workModelOptions}
          selected={values.acceptedWorkModels}
          error={errors?.acceptedWorkModels?.[0]}
        />
        <RadioGroup
          name="remoteScope"
          label="Vagas remotas"
          options={[
            ['any', 'Remoto de qualquer país'],
            ['brazil', 'Só remoto elegível para o Brasil'],
          ]}
          selected={values.remoteScope}
          hint="Com a segunda opção, vagas em outro país são descartadas, remotas ou não; vaga remota sem país informado fica com um aviso."
        />
      </FilterGroup>
      <FilterGroup
        title="Senioridade"
        description="Muda a nota. Só descarta vagas se você marcar a opção abaixo."
      >
        <CheckGroup
          name="acceptedSeniorities"
          label="Senioridades aceitas"
          options={seniorityOptions}
          selected={values.acceptedSeniorities}
          error={errors?.acceptedSeniorities?.[0]}
        />
        <div className="sm:col-span-2">
          <label className="flex items-start gap-2 text-sm font-medium">
            <input
              name="seniorityBlocking"
              type="checkbox"
              defaultChecked={values.seniorityBlocking}
              aria-describedby={seniorityHintId}
              className="mt-0.5 size-4 rounded border-line-strong text-link focus:ring-focus"
            />
            Descartar vagas de outra senioridade
          </label>
          <p id={seniorityHintId} className="mt-1 text-xs text-fg-subtle">
            Vagas sem senioridade no título nunca são descartadas por esta opção.
          </p>
        </div>
      </FilterGroup>
      <FilterGroup title="Preferido" description="Somam pontos na nota; não descartam vagas.">
        <TextField
          name="preferredSkills"
          label="Competências preferenciais"
          value={values.preferredSkills.join(', ')}
          error={errors?.preferredSkills?.[0]}
        />
        <TextField
          name="locations"
          label="Localizações"
          value={values.locations.join(', ')}
          error={errors?.locations?.[0]}
          required
        />
      </FilterGroup>
      <FilterGroup
        title="Excluir"
        description="Uma vaga que cita qualquer um destes é descartada. Full Stack e Backend valem para o cargo, não para uma menção no texto. Inglês descarta vagas que exigem o idioma ou estão escritas em inglês."
      >
        <TextField
          name="excludedSkills"
          label="Competências excluídas"
          value={values.excludedSkills.join(', ')}
          error={errors?.excludedSkills?.[0]}
        />
      </FilterGroup>
      <p className="text-sm text-fg-muted">
        Grafias diferentes do mesmo termo contam como iguais: por exemplo, Front-end, Frontend e
        Front end; React e React.js; Next.js e NextJS.
      </p>
      <div>
        <ActionMessage state={state} />
        <div className="mt-3 flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={pending}
            className="rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary transition-colors duration-150 hover:bg-primary-hover active:bg-primary-pressed focus-ring disabled:cursor-wait disabled:opacity-60"
          >
            <PendingLabel pending={pending} pendingText="Salvando…">
              {submitLabel}
            </PendingLabel>
          </button>
          <button
            type="button"
            // Not a form submission: React resets an uncontrolled form after a form action, which
            // would throw away the unsaved edits the person is previewing.
            onClick={() => {
              if (formRef.current) {
                const data = new FormData(formRef.current);
                setPreviewStale(false);
                startTransition(() => previewAction(data));
              }
            }}
            disabled={previewPending}
            className="rounded-md border border-line-strong px-4 py-2.5 text-sm font-semibold text-fg transition-colors duration-150 hover:bg-surface-sunken active:bg-secondary-hover focus-ring disabled:cursor-wait disabled:opacity-60"
          >
            <PendingLabel pending={previewPending} pendingText="Calculando…">
              Ver impacto
            </PendingLabel>
          </button>
        </div>
        <ImpactPanel state={preview} stale={previewStale && !previewPending} />
      </div>
    </form>
  );
}

function ImpactPanel({ state, stale }: { state: ProfileImpactState; stale: boolean }) {
  const impact = state.status === 'success' ? state.impact : undefined;
  // One live region, always mounted, so screen readers announce each new result.
  return (
    <div role="status" aria-live="polite" className="mt-3 text-sm">
      {state.status === 'error' && <p className="text-danger-fg">{state.message}</p>}
      {impact && (
        <div className={`rounded-md border border-line p-4 ${stale ? 'opacity-60' : ''}`}>
          {stale && (
            <p className="mb-2 font-medium text-warning-fg">
              Desatualizado: você mudou os filtros depois do cálculo. Clique em “Ver impacto” de
              novo.
            </p>
          )}
          <p className="font-semibold">
            Impacto nas {impact.activeJobs} vagas ativas (nada foi salvo)
          </p>
          <ul className="mt-2 space-y-1">
            <li>
              Compatíveis com estes filtros:{' '}
              <strong>
                {impact.draftCompatible} de {impact.activeJobs}
              </strong>
              {impact.currentCompatible !== null &&
                ` (hoje, com o perfil salvo: ${impact.currentCompatible})`}
            </li>
            {impact.currentCompatible !== null && (
              <>
                <li>Passariam a ser compatíveis: {impact.newlyCompatible}</li>
                <li>Deixariam de ser compatíveis: {impact.noLongerCompatible}</li>
              </>
            )}
          </ul>
          {impact.discardReasons.length > 0 && (
            <>
              <p className="mt-3 font-medium">
                {impact.activeJobs - impact.draftCompatible} descartadas, cada uma pelo motivo
                principal:
              </p>
              <ul className="mt-1 space-y-1">
                {impact.discardReasons.map((reason) => (
                  <li key={reason.label}>
                    {reason.label}: {reason.count}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function FilterGroup({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="rounded-md border border-line p-4">
      <legend className="px-1 text-base font-semibold">{title}</legend>
      <p className="text-sm text-fg-muted">{description}</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

function RadioGroup({
  name,
  label,
  options,
  selected,
  hint,
}: {
  name: string;
  label: string;
  options: [string, string][];
  selected: string;
  hint?: string;
}) {
  return (
    <fieldset>
      <legend className="text-sm font-medium">{label}</legend>
      {hint && <p className="mt-1 text-xs text-fg-subtle">{hint}</p>}
      <div className="mt-2 flex flex-wrap gap-3">
        {options.map(([value, text]) => (
          <label key={value} className="flex items-center gap-2 text-sm">
            <input
              name={name}
              type="radio"
              value={value}
              defaultChecked={selected === value}
              className="size-4 border-line-strong text-link focus:ring-focus"
            />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function DeleteProfile({ id, disabled }: { id: string; disabled: boolean }) {
  const [state, formAction, pending] = useActionState(
    deleteCandidateProfileAction,
    initialProfileActionState,
  );
  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (
          !disabled &&
          !window.confirm('Excluir este perfil de candidatura? Esta ação não pode ser desfeita.')
        )
          event.preventDefault();
      }}
      className="mt-4 border-t border-line pt-4"
    >
      <input type="hidden" name="id" value={id} />
      <ActionMessage state={state} />
      <button
        type="submit"
        disabled={disabled || pending}
        title={disabled ? 'Pelo menos um perfil deve permanecer.' : undefined}
        className="mt-2 rounded-md border border-danger-line px-3 py-2 text-sm font-semibold text-danger-fg transition-colors duration-150 hover:bg-danger-subtle focus-ring disabled:cursor-not-allowed disabled:border-line disabled:text-fg-subtle"
      >
        <PendingLabel pending={pending} pendingText="Excluindo…">
          Excluir perfil
        </PendingLabel>
      </button>
      {disabled && (
        <p className="mt-2 text-sm text-fg-subtle">Pelo menos um perfil deve permanecer.</p>
      )}
    </form>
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
  type?: 'text' | 'number';
}) {
  // The create form and every saved profile render the same fields: keep their ids unique.
  const id = `profile-${name}-${useId()}`;
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-fg-subtle">
          {hint}
        </p>
      )}
      <input
        id={id}
        name={name}
        defaultValue={value}
        required={required}
        type={type}
        {...(type === 'number' ? { min: 0, max: 100, step: 1, inputMode: 'numeric' as const } : {})}
        aria-describedby={
          [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ') ||
          undefined
        }
        className="mt-2 w-full rounded-md border border-line-strong px-3 py-2 text-sm outline-none focus:border-focus focus:ring-2 focus:ring-focus-halo"
      />
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-danger-fg">
          {error}
        </p>
      )}
    </div>
  );
}

function CheckGroup<T extends string>({
  name,
  label,
  options,
  selected,
  error,
}: {
  name: string;
  label: string;
  options: T[];
  selected: T[];
  error?: string;
}) {
  return (
    <fieldset>
      <legend className="text-sm font-medium">{label}</legend>
      <div className="mt-2 flex flex-wrap gap-3">
        {options.map((option) => (
          <label key={option} className="flex items-center gap-2 text-sm">
            <input
              name={name}
              type="checkbox"
              value={option}
              defaultChecked={selected.includes(option)}
              className="size-4 rounded border-line-strong text-link focus:ring-focus"
            />
            {optionLabels[option as string] ?? option}
          </label>
        ))}
      </div>
      {error && <p className="mt-1 text-sm text-danger-fg">{error}</p>}
    </fieldset>
  );
}

function ActionMessage({ state }: { state: ProfileActionState }) {
  return state.status === 'idle' ? null : (
    <p
      role="status"
      className={state.status === 'error' ? 'text-sm text-danger-fg' : 'text-sm text-success-fg'}
    >
      {state.message}
    </p>
  );
}

const emptyProfile: Omit<CandidateProfile, 'id'> = {
  name: '',
  desiredRoles: [],
  acceptedSeniorities: [],
  requiredSkills: [],
  preferredSkills: [],
  excludedSkills: [],
  acceptedWorkModels: [],
  locations: [],
};
