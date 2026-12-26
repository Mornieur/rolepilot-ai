export type OpportunityStep = { href: string; label: string; done: boolean };

/**
 * Where the person is on this job, in the order the page asks for: each step jumps to its section.
 * The first one missing is the current step.
 */
export function OpportunitySteps({ steps }: { steps: OpportunityStep[] }) {
  const current = steps.findIndex((step) => !step.done);
  return (
    <nav aria-label="Etapas desta vaga" className="mt-6">
      <ol className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        {steps.map((step, index) => {
          const active = index === current;
          return (
            <li key={step.href}>
              <a
                href={step.href}
                aria-current={active ? 'step' : undefined}
                className={`flex min-h-14 items-center gap-3 rounded-md border px-3 py-2 text-sm transition-colors duration-150 hover:bg-surface-sunken focus-ring ${
                  active ? 'border-primary bg-primary-subtle' : 'border-line bg-surface'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`grid size-7 shrink-0 place-items-center rounded-full border text-xs font-semibold ${
                    active
                      ? 'border-primary bg-primary text-on-primary'
                      : 'border-line-strong text-fg-muted'
                  }`}
                >
                  {step.done ? '✓' : index + 1}
                </span>
                <span className="min-w-0">
                  <span className="block font-medium text-fg">{step.label}</span>
                  <span className="block text-xs text-fg-muted">
                    {step.done ? 'Feito' : active ? 'Próximo passo' : 'Depois'}
                  </span>
                </span>
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
