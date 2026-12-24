import Link from 'next/link';
import { Alert, Card, EmptyState, Surface } from '@/components/feitoza-ui';
import { PageContainer, PageContent, PageHeader } from '@/components/page-layout';
import { loadPersistedJobs } from '@/features/jobs/server/load-jobs';
import { requirePageUser } from '@/features/auth/server/auth';
import { formatDateTime } from '@/lib/format';
import { textLink } from '@/components/button-styles';

export const dynamic = 'force-dynamic';

const linkClass = `text-sm ${textLink}`;

function parsePage(value: string | undefined) {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 && page <= 10_000 ? page : 1;
}

export default async function JobsPage({
  searchParams,
}: {
  searchParams?: Promise<{ pagina?: string }>;
} = {}) {
  await requirePageUser();
  const page = parsePage((await searchParams)?.pagina);
  const result = await loadPersistedJobs(page);
  if (result.error || !result.jobs)
    return (
      <PageContainer>
        <div className="mx-auto max-w-4xl">
          <Surface className="p-6">
            <Alert variant="danger" title="Vagas salvas indisponíveis">
              {result.error}
            </Alert>
          </Surface>
        </div>
      </PageContainer>
    );

  return (
    <PageContainer>
      <PageContent>
        <PageHeader
          title="Vagas coletadas"
          description="Estas são todas as vagas coletadas das fontes monitoradas. Use Avaliar vagas para encontrar as mais compatíveis com um perfil."
          actions={
            <div className="flex flex-wrap gap-4">
              <Link href="/jobs/evaluate" className={linkClass}>
                Avaliar vagas
              </Link>
              <Link href="/" className={linkClass}>
                Voltar ao início
              </Link>
            </div>
          }
        />
        {result.jobs.length === 0 && (result.total ?? 0) > 0 ? (
          <EmptyState
            className="mt-6"
            title="Esta página não existe"
            description="A lista mudou desde a última visita."
            action={
              <Link href="/jobs" className={linkClass}>
                Ir para a primeira página
              </Link>
            }
          />
        ) : result.jobs.length === 0 ? (
          <EmptyState
            className="mt-6"
            title="Nenhuma vaga coletada ainda"
            description="Faça uma prévia manual de uma empresa Greenhouse e salve as vagas."
            action={
              <Link href="/jobs/evaluate" className={linkClass}>
                Avaliar vagas
              </Link>
            }
          />
        ) : (
          <div className="mt-6 space-y-4">
            <Pagination
              page={page}
              pageSize={result.pageSize ?? 50}
              total={result.total ?? result.jobs.length}
            />
            {result.jobs.map((job) => (
              <article key={job.id}>
                <Card className="p-5">
                  <h2 className="break-words text-lg font-semibold">{job.title}</h2>
                  <p className="mt-1 text-sm text-fg-muted">
                    {job.provider} · {job.location ?? 'Localização não informada'}
                  </p>
                  {job.departments.length > 0 && (
                    <p className="mt-3 break-words text-sm">
                      Departamentos: {job.departments.join(', ')}
                    </p>
                  )}
                  {job.offices.length > 0 && (
                    <p className="mt-1 break-words text-sm">
                      Escritórios: {job.offices.join(', ')}
                    </p>
                  )}
                  <p className="mt-3 break-words text-xs text-fg-subtle">
                    Fonte atualizada:{' '}
                    {job.sourceUpdatedAt ? formatDateTime(job.sourceUpdatedAt) : 'Não informado'} ·
                    Visto pela primeira vez: {formatDateTime(job.firstSeenAt)} · Visto por último:{' '}
                    {formatDateTime(job.lastSeenAt)}
                  </p>
                  <a
                    href={job.originalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={`mt-3 inline-block ${linkClass}`}
                  >
                    Abrir fonte original <span className="sr-only">(abre em nova aba)</span>
                  </a>
                </Card>
              </article>
            ))}
            <Pagination
              page={page}
              pageSize={result.pageSize ?? 50}
              total={result.total ?? result.jobs.length}
              position="bottom"
            />
          </div>
        )}
      </PageContent>
    </PageContainer>
  );
}

function Pagination({
  page,
  pageSize,
  total,
  position = 'top',
}: {
  page: number;
  pageSize: number;
  total: number;
  position?: 'top' | 'bottom';
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);
  const href = (target: number) => (target === 1 ? '/jobs' : `/jobs?pagina=${target}`);
  return (
    <nav
      aria-label={position === 'top' ? 'Páginas de vagas' : 'Páginas de vagas (fim da lista)'}
      className="flex flex-wrap items-center justify-between gap-3 text-sm"
    >
      <p className="text-fg-muted">
        {first}–{last} de {total} {total === 1 ? 'vaga' : 'vagas'} · página {page} de {pages}
      </p>
      {pages > 1 && (
        <div className="flex gap-4">
          {page > 1 && (
            <Link href={href(page - 1)} className={linkClass}>
              Página anterior
            </Link>
          )}
          {page < pages && (
            <Link href={href(page + 1)} className={linkClass}>
              Próxima página
            </Link>
          )}
        </div>
      )}
    </nav>
  );
}
