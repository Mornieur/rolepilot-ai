'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

import { Alert, Button } from '@/components/feitoza-ui';
import type { SectionFailure } from '@/lib/diagnostics';
import { PendingLabel } from '@/components/pending-label';

/**
 * Failure notice for ONE region of a page. `what` is a short pt-BR noun phrase naming exactly
 * what is unavailable (e.g. "as decisões desta lista"), so the rest of the page keeps working.
 */
export function SectionFailureNotice({
  failure,
  what,
  note,
  className,
}: {
  failure: SectionFailure;
  what: string;
  /** What the person still sees meanwhile, e.g. the list without their decisions. */
  note?: string;
  className?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const permission = failure.kind === 'permission';
  const message = permission
    ? `Você não tem acesso a esta informação (${what}). Entre de novo ou escolha um dos seus perfis.`
    : failure.kind === 'transient'
      ? `Não conseguimos carregar ${what} agora. Seus dados não foram alterados.`
      : `Algo deu errado ao carregar ${what}. Se continuar, informe a referência abaixo.`;
  return (
    <Alert
      className={className}
      variant={permission ? 'warning' : 'danger'}
      title="Informação indisponível"
      role="alert"
    >
      <p>{message}</p>
      {note && <p className="mt-1">{note}</p>}
      {permission && (
        <p className="mt-2 flex flex-wrap gap-4">
          <Link className="font-medium underline underline-offset-4" href="/profiles">
            Ver seus perfis
          </Link>
          <Link className="font-medium underline underline-offset-4" href="/login">
            Entrar de novo
          </Link>
        </p>
      )}
      {!permission && (
        <p className="mt-2 text-xs">
          Operação: {failure.operation} · Código: {failure.code} · Referência: {failure.reference}
        </p>
      )}
      {!permission && (
        <Button
          type="button"
          variant="secondary"
          className="mt-3"
          disabled={pending}
          onClick={() => startTransition(() => router.refresh())}
        >
          <PendingLabel pending={pending} pendingText="Tentando…">
            Tentar de novo
          </PendingLabel>
        </Button>
      )}
    </Alert>
  );
}
