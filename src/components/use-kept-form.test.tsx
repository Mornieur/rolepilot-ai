import { fireEvent, render, screen } from '@testing-library/react';
import { useActionState } from 'react';
import { describe, expect, it } from 'vitest';

import { useKeptForm } from './use-kept-form';

type State = { status: 'idle' | 'success' | 'error' };

function Example() {
  const [state, action] = useActionState(
    async (_: State, data: FormData): Promise<State> => ({
      status: data.get('title') === 'certo' ? 'success' : 'error',
    }),
    { status: 'idle' } as State,
  );
  const form = useKeptForm(state, action, { clearOnSuccess: true });
  return (
    <form {...form} action={action}>
      <label>
        Cargo <input name="title" />
      </label>
      <button type="submit">Salvar</button>
      <p>{state.status}</p>
    </form>
  );
}

describe('useKeptForm', () => {
  it('keeps what was typed after an error and clears it after success', async () => {
    render(<Example />);
    const field = screen.getByRole('textbox');
    fireEvent.change(field, { target: { value: 'errado' } });
    fireEvent.click(screen.getByRole('button'));
    await screen.findByText('error');
    expect(field).toHaveValue('errado');

    fireEvent.change(field, { target: { value: 'certo' } });
    fireEvent.click(screen.getByRole('button'));
    await screen.findByText('success');
    expect(field).toHaveValue('');
  });
});
