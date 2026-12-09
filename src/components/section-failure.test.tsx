import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

import { SectionFailureNotice } from './section-failure';

const failure = (kind: 'permission' | 'transient' | 'error') => ({
  operation: 'carregar decisões',
  code: '57014',
  reference: 'abc12345',
  kind,
});

describe('SectionFailureNotice', () => {
  beforeEach(() => refresh.mockReset());

  it('permission: explains access, has no retry and no diagnostic line', () => {
    render(<SectionFailureNotice failure={failure('permission')} what="as decisões" />);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Você não tem acesso a esta informação (as decisões). Entre de novo ou escolha um dos seus perfis.',
    );
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Referência/)).not.toBeInTheDocument();
  });

  it('transient: reassures, shows operation/code/reference and retries with router.refresh', () => {
    render(<SectionFailureNotice failure={failure('transient')} what="as decisões" />);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Não conseguimos carregar as decisões agora. Seus dados não foram alterados.',
    );
    expect(
      screen.getByText('Operação: carregar decisões · Código: 57014 · Referência: abc12345'),
    ).toBeInTheDocument();
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('error: asks for the reference and offers retry', () => {
    render(<SectionFailureNotice failure={failure('error')} what="o resumo" />);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Algo deu errado ao carregar o resumo. Se continuar, informe a referência abaixo.',
    );
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeEnabled();
  });
});
