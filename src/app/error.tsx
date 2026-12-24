'use client';

import Link from 'next/link';
import { useEffect, useRef, useTransition } from 'react';

import { Alert, Button } from '@/components/feitoza-ui';
import { PageContainer, PageContent } from '@/components/page-layout';
import { PendingLabel } from '@/components/pending-label';
import { textLink } from '@/components/button-styles';

/**
 * A page failed to render (on the server while navigating, or in the browser). The menu stays
 * (the root layout is outside this boundary), the person can try the same page again without
 * reloading, or go back to Início. The server-side message never reaches the browser in
 * production; only the digest does, which matches the server logs.
 */
export default function RouteError({ error, retry }: { error: unknown; retry: () => void }) {
  const [pending, startTransition] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  const digest =
    error && typeof error === 'object' && 'digest' in error && typeof error.digest === 'string'
      ? error.digest
      : null;
  // Focus moves to the message, so keyboard and screen reader users land on what happened.
  useEffect(() => heading.current?.focus(), []);
  return (
    <PageContainer>
      <PageContent>
        <Alert variant="danger" role="alert" className="max-w-2xl">
          <h1 ref={heading} tabIndex={-1} className="text-lg font-semibold outline-none">
            Não foi possível abrir esta página
          </h1>
          <p className="mt-2">
            A página não carregou. Seus dados não foram alterados. Tente de novo; se continuar,
            volte ao início e abra a página pelo menu.
          </p>
          {digest && <p className="mt-2 text-xs">Referência: {digest}</p>}
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <Button
              type="button"
              disabled={pending}
              aria-busy={pending}
              onClick={() => startTransition(() => retry())}
            >
              <PendingLabel pending={pending} pendingText="Tentando de novo…">
                Tentar de novo
              </PendingLabel>
            </Button>
            <Link href="/" className={textLink}>
              Voltar ao início
            </Link>
          </div>
        </Alert>
      </PageContent>
    </PageContainer>
  );
}
