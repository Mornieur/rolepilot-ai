import { Surface } from '@/components/feitoza-ui';
import { linkedInSearches } from '@/features/manual-jobs/linkedin';
import type { CandidateProfile } from '@/types/domain';

const link =
  'inline-flex min-h-10 items-center rounded-md border border-line-strong px-3 py-1.5 text-sm font-medium text-link transition-colors duration-150 hover:bg-surface-sunken active:bg-secondary-hover focus-ring';

export function LinkedInSearches({ profile }: { profile: CandidateProfile }) {
  const searches = linkedInSearches(profile);
  return (
    <Surface className="mt-6 p-5">
      <section aria-labelledby="linkedin-searches">
        <h2 id="linkedin-searches" className="text-lg font-semibold">
          Buscar no LinkedIn
        </h2>
        <p className="mt-1 text-sm text-fg-muted">
          Os atalhos abrem a busca do próprio LinkedIn com os cargos deste perfil, na última semana.
          O RolePilot não lê os resultados: copie o link do que interessar para o formulário abaixo.
        </p>
        {searches.length ? (
          <ul className="mt-4 grid gap-4">
            {searches.map((search) => (
              <li key={search.role}>
                <p className="text-sm font-medium [overflow-wrap:anywhere]">{search.role}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <a className={link} href={search.posts} target="_blank" rel="noopener noreferrer">
                    Publicações
                    <span className="sr-only"> sobre {search.role} (abre em nova aba)</span>
                  </a>
                  <a className={link} href={search.jobs} target="_blank" rel="noopener noreferrer">
                    Vagas<span className="sr-only"> de {search.role} (abre em nova aba)</span>
                  </a>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm">Adicione cargos desejados ao perfil para ver os atalhos.</p>
        )}
      </section>
    </Surface>
  );
}
