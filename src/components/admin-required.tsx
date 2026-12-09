import Link from 'next/link';

import { Alert, Surface } from '@/components/feitoza-ui';
import { PageContainer, PageContent } from '@/components/page-layout';

/**
 * Permission state for admin-only pages. A signed-in person without the admin role sees why the
 * page is unavailable instead of a thrown error page; nothing admin-only is loaded for them.
 */
export function AdminRequired({ title }: { title: string }) {
  return (
    <PageContainer>
      <PageContent>
        <Surface className="mx-auto max-w-xl p-6">
          <Alert variant="warning" title={`${title}: acesso restrito`} role="alert">
            Esta área é só para administração. Seus perfis e vagas continuam disponíveis no início.
          </Alert>
          <Link
            href="/"
            className="mt-5 inline-block font-medium text-sky-700 dark:text-cyan-300 underline underline-offset-4"
          >
            Voltar ao início
          </Link>
        </Surface>
      </PageContent>
    </PageContainer>
  );
}
