'use client';

import { useId, useState, type ReactNode } from 'react';

import { Button, Dialog } from '@/components/feitoza-ui';

/**
 * A delete form that asks first, in a dialog. Only the red button in the dialog submits; Escape,
 * the backdrop, "Fechar" and "Cancelar" leave everything as it was and return the focus.
 */
export function ConfirmDelete({
  id,
  label,
  title,
  description,
  action,
  pending,
  disabled = false,
  message,
  disabledHint,
}: {
  id: string;
  label: string;
  title: string;
  description: string;
  action: (formData: FormData) => void;
  pending: boolean;
  disabled?: boolean;
  /** The result of the last attempt. */
  message: ReactNode;
  disabledHint?: string;
}) {
  const [open, setOpen] = useState(false);
  const formId = useId();
  return (
    <div className="mt-4 border-t border-line pt-4">
      <form id={formId} action={action} onSubmit={() => setOpen(false)}>
        <input type="hidden" name="id" value={id} />
      </form>
      {message}
      <Button
        className="mt-2"
        variant="secondary"
        size="sm"
        disabled={disabled}
        loading={pending}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {pending ? 'Excluindo…' : label}
      </Button>
      {disabled && disabledHint && <p className="mt-2 text-sm text-fg-subtle">{disabledHint}</p>}
      <Dialog
        open={open}
        onOpenChange={setOpen}
        size="sm"
        title={title}
        description={description}
        closeLabel="Fechar"
        actions={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" form={formId} variant="danger">
              {label}
            </Button>
          </>
        }
      />
    </div>
  );
}
