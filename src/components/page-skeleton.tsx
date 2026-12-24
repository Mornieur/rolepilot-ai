import { PageContainer, PageContent, PageHeader } from '@/components/page-layout';

const bar = 'animate-pulse rounded bg-surface-sunken motion-reduce:animate-none';

/** Decorative placeholder blocks for one region; the wait is announced by the caller. */
export function SkeletonBlocks({
  layout = 'cards',
  count = 3,
}: {
  layout?: 'cards' | 'metrics' | 'form';
  count?: number;
}) {
  if (layout === 'metrics')
    return (
      <div aria-hidden="true" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="rounded-xl border border-line bg-surface p-4">
            <div className={`h-7 w-12 ${bar}`} />
            <div className={`mt-2 h-4 w-3/4 ${bar}`} />
          </div>
        ))}
      </div>
    );
  if (layout === 'form')
    return (
      <div aria-hidden="true" className="grid gap-4 rounded-xl border border-line bg-surface p-5">
        {Array.from({ length: count }, (_, index) => (
          <div key={index}>
            <div className={`h-4 w-32 ${bar}`} />
            <div className={`mt-2 h-10 w-full ${bar}`} />
          </div>
        ))}
        <div className={`h-10 w-40 rounded-lg ${bar}`} />
      </div>
    );
  return (
    <div aria-hidden="true" className="grid gap-4">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="rounded-xl border border-line bg-surface p-5">
          <div className={`h-5 w-1/2 ${bar}`} />
          <div className={`mt-3 h-4 w-1/3 ${bar}`} />
          <div className={`mt-5 h-9 w-72 max-w-full rounded-lg ${bar}`} />
        </div>
      ))}
    </div>
  );
}

/**
 * Route-level `loading.tsx` content. Navigation commits at once (Next shows this while the
 * dynamic page renders on the server): the header is real, the rest is a skeleton, and one
 * polite status message says what is loading.
 */
export function PageSkeleton({
  title,
  description,
  message,
  layout = 'cards',
  withMetrics = false,
}: {
  /** Omit for a generic wait (the root fallback), where the destination is not known. */
  title?: string;
  description?: string;
  message: string;
  layout?: 'cards' | 'form';
  withMetrics?: boolean;
}) {
  return (
    <PageContainer>
      <PageContent>
        {title ? (
          <PageHeader title={title} description={description} />
        ) : (
          <div aria-hidden="true" className="border-b border-line pb-8">
            <div className={`mt-3 h-9 w-2/3 max-w-xl ${bar}`} />
            <div className={`mt-4 h-5 w-full max-w-2xl ${bar}`} />
          </div>
        )}
        <section className="mt-6" aria-busy="true" aria-label={message}>
          <p role="status" className="text-sm font-medium text-fg-muted">
            {message}
          </p>
          <div className="mt-4 grid gap-6">
            {withMetrics && <SkeletonBlocks layout="metrics" />}
            <SkeletonBlocks layout={layout} />
          </div>
        </section>
      </PageContent>
    </PageContainer>
  );
}
