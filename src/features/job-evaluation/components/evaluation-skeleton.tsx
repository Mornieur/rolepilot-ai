/**
 * Placeholder for the results region only: the page header and the profile form stay rendered.
 * One status message (polite) announces the wait; the bars are decorative.
 */
export function EvaluationSkeleton() {
  return (
    <section className="mt-8" aria-label="Resultados da avaliação" aria-busy="true">
      <p role="status" className="text-sm font-medium text-fg-muted">
        Avaliando as vagas com as regras do perfil…
      </p>
      <div aria-hidden="true" className="mt-4 grid gap-4">
        <div className="h-5 w-64 animate-pulse rounded bg-surface-sunken motion-reduce:animate-none" />
        {[0, 1, 2].map((index) => (
          <div key={index} className="rounded-xl border border-line bg-surface p-5">
            <div className="h-5 w-1/2 animate-pulse rounded bg-surface-sunken motion-reduce:animate-none" />
            <div className="mt-3 h-4 w-1/3 animate-pulse rounded bg-surface-sunken motion-reduce:animate-none" />
            <div className="mt-5 h-9 w-72 max-w-full animate-pulse rounded-lg bg-surface-sunken motion-reduce:animate-none" />
          </div>
        ))}
      </div>
    </section>
  );
}
