import { PageSkeleton } from '@/components/page-skeleton';

/**
 * Fallback for every route without its own loading.tsx (Início and the signed-out pages). The
 * destination is not known here, so the header is a skeleton as well.
 */
export default function RootLoading() {
  return <PageSkeleton message="Carregando a página…" />;
}
