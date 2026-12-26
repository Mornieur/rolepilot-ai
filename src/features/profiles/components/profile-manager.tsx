'use client';

import { startTransition, useActionState, useState, type ReactNode } from 'react';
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
import { useKeptForm } from '@/components/use-kept-form';
import { ConfirmDelete } from '@/components/confirm-delete';
import { Button, Checkbox, Input, Radio, RadioGroup, Surface } from '@/components/feitoza-ui';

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
  const { ref: formRef, onSubmit } = useKeptForm(state, formAction, { clearOnSuccess: !profile });
  // Set when a field changes after the last "Ver impacto": the result no longer matches the form.
  const [previewStale, setPreviewStale] = useState(false);
  const values = { ...emptyProfile, ...matchingDefaults, ...profile };
  const errors = state.fieldErrors ?? preview.fieldErrors;
  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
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
        <RadioOptions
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
        <Checkbox
          name="seniorityBlocking"
          label="Descartar vagas de outra senioridade"
          helperText="Vagas sem senioridade no título nunca são descartadas por esta opção."
          defaultChecked={values.seniorityBlocking}
          className="sm:col-span-2"
        />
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
          <Button type="submit" loading={pending}>
            {pending ? 'Salvando…' : submitLabel}
          </Button>
          <Button
            variant="secondary"
            // Not a form submission: React resets an uncontrolled form after a form action, which
            // would throw away the unsaved edits the person is previewing.
            onClick={() => {
              if (formRef.current) {
                const data = new FormData(formRef.current);
                setPreviewStale(false);
                startTransition(() => previewAction(data));
              }
            }}
            loading={previewPending}
          >
            {previewPending ? 'Calculando…' : 'Ver impacto'}
          </Button>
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

function RadioOptions({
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
    <RadioGroup legend={label} helperText={hint}>
      {options.map(([value, text]) => (
        <Radio
          key={value}
          name={name}
          value={value}
          label={text}
          defaultChecked={selected === value}
        />
      ))}
    </RadioGroup>
  );
}

function DeleteProfile({ id, disabled }: { id: string; disabled: boolean }) {
  const [state, formAction, pending] = useActionState(
    deleteCandidateProfileAction,
    initialProfileActionState,
  );
  return (
    <ConfirmDelete
      id={id}
      label="Excluir perfil"
      title="Excluir este perfil?"
      description="Também apaga o currículo-base, as decisões, notas, análises, pesquisas, currículos por vaga e candidaturas deste perfil. Esta ação não pode ser desfeita."
      action={formAction}
      pending={pending}
      disabled={disabled}
      disabledHint="Pelo menos um perfil deve permanecer."
      message={<ActionMessage state={state} />}
    />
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
      {...(type === 'number' ? { min: 0, max: 100, step: 1, inputMode: 'numeric' as const } : {})}
      fullWidth
    />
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
          <Checkbox
            key={option}
            name={name}
            value={option}
            label={optionLabels[option as string] ?? option}
            defaultChecked={selected.includes(option)}
          />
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
