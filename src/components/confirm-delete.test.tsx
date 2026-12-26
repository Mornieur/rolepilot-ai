import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { ConfirmDelete } from './confirm-delete';

// jsdom has no modal dialogs: open and close through the attribute, as the browser does.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});

const setup = (props: Partial<Parameters<typeof ConfirmDelete>[0]> = {}) => {
  const action = vi.fn();
  render(
    <ConfirmDelete
      id="item-1"
      label="Excluir perfil"
      title="Excluir este perfil?"
      description="Esta ação não pode ser desfeita."
      action={action}
      pending={false}
      message={null}
      {...props}
    />,
  );
  return action;
};

describe('ConfirmDelete', () => {
  it('asks first, and sends nothing when the person cancels', () => {
    const action = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Excluir perfil' }));
    const dialog = screen.getByRole('dialog', { name: 'Excluir este perfil?' });
    expect(dialog).toHaveAccessibleDescription('Esta ação não pode ser desfeita.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();
  });

  it('submits the id once from the dialog and closes it', async () => {
    const action = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Excluir perfil' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Excluir perfil' }));
    await waitFor(() => expect(action).toHaveBeenCalledOnce());
    expect((action.mock.calls[0][0] as FormData).get('id')).toBe('item-1');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is busy while deleting, and explains when deletion is not allowed', () => {
    setup({ pending: true });
    const busy = screen.getByRole('button', { name: 'Excluindo…' });
    expect(busy).toBeDisabled();
    expect(busy).toHaveAttribute('aria-busy', 'true');
    setup({ disabled: true, disabledHint: 'Pelo menos um perfil deve permanecer.' });
    expect(screen.getByRole('button', { name: 'Excluir perfil' })).toBeDisabled();
    expect(screen.getByText('Pelo menos um perfil deve permanecer.')).toBeInTheDocument();
  });
});
