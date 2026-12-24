import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import RouteError from './error';

describe('route error boundary', () => {
  it('explains the failure, focuses it and retries the same page', () => {
    const retry = vi.fn();
    render(
      <RouteError error={Object.assign(new Error('x'), { digest: 'abc123' })} retry={retry} />,
    );
    const heading = screen.getByRole('heading', { name: 'Não foi possível abrir esta página' });
    expect(heading).toHaveFocus();
    expect(screen.getByRole('alert')).toHaveTextContent('Seus dados não foram alterados.');
    expect(screen.getByText('Referência: abc123')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voltar ao início' })).toHaveAttribute('href', '/');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('does not show a reference for errors without a digest', () => {
    render(<RouteError error="falhou" retry={vi.fn()} />);
    expect(screen.queryByText(/Referência/)).not.toBeInTheDocument();
  });
});
