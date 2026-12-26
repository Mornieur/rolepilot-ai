'use client';

import { startTransition, useLayoutEffect, useRef, type FormEvent } from 'react';

/**
 * React resets an uncontrolled form after its action, even when the answer is an error, and the
 * person loses what was typed. This sends the same data without that reset; with `clearOnSuccess`
 * the form is emptied only when the action worked.
 */
export function useKeptForm(
  state: { status: string },
  action: (data: FormData) => void,
  { clearOnSuccess = false }: { clearOnSuccess?: boolean } = {},
) {
  const ref = useRef<HTMLFormElement>(null);
  // Before the success message is painted, so nothing typed after it is erased.
  useLayoutEffect(() => {
    if (clearOnSuccess && state.status === 'success') ref.current?.reset();
  }, [clearOnSuccess, state]);
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  };
  return { ref, onSubmit };
}
