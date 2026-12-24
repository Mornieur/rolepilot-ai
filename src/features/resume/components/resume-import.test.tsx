import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const extract = vi.hoisted(() => vi.fn());
vi.mock('@/features/resume/pdf/extract-text', async (original) => ({
  ...(await original<typeof import('@/features/resume/pdf/extract-text')>()),
  extractResumeText: extract,
}));

import { ResumeImport } from './resume-import';

const pdf = (name = 'curriculo.pdf') => new File([new Uint8Array(2048)], name);
const read = (text = '# Experiência\n- Texto lido do arquivo.') => ({
  ok: true,
  text,
  pages: 2,
  pagesRead: 2,
  pagesWithoutText: [],
  unreadableCharacters: 0,
});
const choose = (file = pdf()) =>
  fireEvent.change(screen.getByLabelText('Selecionar PDF'), { target: { files: [file] } });

function setup(draft = false) {
  const onAccept = vi.fn();
  render(<ResumeImport hasDraft={() => draft} announce={vi.fn()} onAccept={onAccept} />);
  return onAccept;
}

describe('ResumeImport', () => {
  // Braces matter: a function returned from beforeEach runs as its cleanup.
  beforeEach(() => {
    extract.mockReset();
  });

  it('shows limits first, then name, size, pages and a preview before changing anything', async () => {
    extract.mockResolvedValue(read());
    const onAccept = setup();
    expect(screen.getByText(/Até 5 MB, 20 páginas e 30\.000 caracteres/)).toBeInTheDocument();
    choose();
    expect(await screen.findByText('curriculo.pdf · 2 KB · 2 páginas')).toBeInTheDocument();
    expect(onAccept).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Usar este texto' }));
    expect(onAccept).toHaveBeenCalledWith('# Experiência\n- Texto lido do arquivo.');
  });

  it('asks before replacing a draft and lets the person go back', async () => {
    extract.mockResolvedValue(read());
    const onAccept = setup(true);
    choose();
    fireEvent.click(await screen.findByRole('button', { name: 'Usar este texto' }));
    expect(onAccept).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar à prévia' }));
    fireEvent.click(screen.getByRole('button', { name: 'Usar este texto' }));
    fireEvent.click(screen.getByRole('button', { name: 'Substituir texto do editor' }));
    expect(onAccept).toHaveBeenCalledOnce();
  });

  it('cancels a reading: the late result is ignored', async () => {
    let finish: (value: unknown) => void = () => undefined;
    extract.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const onAccept = setup();
    choose();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(extract.mock.calls[0][1].signal.aborted).toBe(true);
    finish(read());
    await waitFor(() => expect(screen.getByText(/Importação cancelada/)).toBeInTheDocument());
    expect(screen.queryByText('Prévia do texto importado')).not.toBeInTheDocument();
    expect(onAccept).not.toHaveBeenCalled();
  });

  it('keeps only the last file when it is swapped during the reading', async () => {
    const pending: ((value: unknown) => void)[] = [];
    extract.mockImplementation(() => new Promise((resolve) => pending.push(resolve)));
    setup();
    choose(pdf('antigo.pdf'));
    choose(pdf('novo.pdf'));
    pending[1](read('Texto do arquivo novo.'));
    expect(await screen.findByText('Texto do arquivo novo.')).toBeInTheDocument();
    pending[0](read('Texto do arquivo antigo.'));
    await Promise.resolve();
    expect(screen.queryByText('Texto do arquivo antigo.')).not.toBeInTheDocument();
  });

  it('names each failure, retries the same file and warns about an incomplete reading', async () => {
    extract.mockResolvedValueOnce({ ok: false, error: 'protected' });
    setup();
    choose();
    expect(await screen.findByRole('alert')).toHaveTextContent('PDF protegido por senha');
    extract.mockResolvedValueOnce({ ...read(), pages: 25, pagesRead: 20 });
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Leitura incompleta')).toBeInTheDocument();
    expect(extract).toHaveBeenCalledTimes(2);
  });
});
