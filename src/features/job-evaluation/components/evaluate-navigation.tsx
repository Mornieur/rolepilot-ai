'use client';

import { useRouter } from 'next/navigation';
import { createContext, useContext, useTransition, type FormEvent, type ReactNode } from 'react';

import { Button, Select } from '@/components/feitoza-ui';
import { EvaluationSkeleton } from './evaluation-skeleton';
import { PendingLabel } from '@/components/pending-label';

/**
 * Choosing a profile navigates on the client inside a transition: the document is not reloaded,
 * the menu, header and form stay usable, and the pending state reaches both the button and the
 * results region at once. The Next router keeps only the latest navigation, so after two quick
 * choices the page ends on the last one even when the first response arrives later.
 */
const PendingContext = createContext<{ pending: boolean; evaluate: (url: string) => void }>({
  pending: false,
  evaluate: () => {},
});

export function EvaluateNavigation({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const evaluate = (url: string) => startTransition(() => router.push(url, { scroll: false }));
  return <PendingContext value={{ pending, evaluate }}>{children}</PendingContext>;
}

export function EvaluateProfileForm({
  profiles,
  selectedProfileId,
}: {
  profiles: Array<{ id: string; name: string }>;
  selectedProfileId?: string;
}) {
  const { pending, evaluate } = useContext(PendingContext);
  function submit(event: FormEvent<HTMLFormElement>) {
    // Without JavaScript the form still works as a plain GET to the same page.
    event.preventDefault();
    const profileId = new FormData(event.currentTarget).get('profileId');
    const params = new URLSearchParams();
    if (typeof profileId === 'string' && profileId) params.set('profileId', profileId);
    const query = params.toString();
    evaluate(query ? `/jobs/evaluate?${query}` : '/jobs/evaluate');
  }
  return (
    <form
      action="/jobs/evaluate"
      onSubmit={submit}
      className="flex flex-col gap-3 sm:flex-row sm:items-end"
    >
      <div className="min-w-0 flex-1">
        <Select
          id="profileId"
          name="profileId"
          label="Perfil"
          defaultValue={selectedProfileId}
          fullWidth
        >
          <option value="">Escolha um perfil</option>
          {profiles.map((candidate) => (
            <option key={candidate.id} value={candidate.id}>
              {candidate.name}
            </option>
          ))}
        </Select>
      </div>
      {/* Stays enabled while pending: a new choice replaces the one in flight. */}
      <Button
        type="submit"
        // With results on screen, the next step is opening a job, not evaluating again.
        variant={selectedProfileId ? 'secondary' : 'primary'}
        className="w-full sm:w-auto"
        aria-busy={pending}
      >
        <PendingLabel pending={pending} pendingText="Avaliando…">
          Avaliar vagas
        </PendingLabel>
      </Button>
    </form>
  );
}

/** While a new choice is loading, only this region shows the skeleton. */
export function EvaluationResultsRegion({ children }: { children: ReactNode }) {
  const { pending } = useContext(PendingContext);
  return pending ? <EvaluationSkeleton /> : children;
}
