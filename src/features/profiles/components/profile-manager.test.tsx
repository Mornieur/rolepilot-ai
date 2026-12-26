import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const preview = vi.hoisted(() => vi.fn());
vi.mock('@/features/profiles/impact-actions', () => ({ previewProfileImpactAction: preview }));

vi.mock('@/features/profiles/actions', () => ({
  createCandidateProfileAction: vi.fn(),
  updateCandidateProfileAction: vi.fn(),
  deleteCandidateProfileAction: vi.fn(),
}));

import { ProfileManager } from './profile-manager';
import type { CandidateProfile } from '@/types/domain';

const profile: CandidateProfile = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Frontend specialist',
  desiredRoles: ['Frontend Engineer'],
  acceptedSeniorities: ['senior'],
  requiredSkills: ['React'],
  preferredSkills: [],
  excludedSkills: [],
  acceptedWorkModels: ['remote'],
  locations: ['Brazil'],
};

describe('ProfileManager', () => {
  it('renders the create form and guides an empty profile list', () => {
    render(<ProfileManager profiles={[]} />);
    expect(screen.getByRole('textbox', { name: 'Nome do perfil' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Nenhum perfil de candidatura ainda. Crie o primeiro acima para receber vagas na Caixa.',
      ),
    ).toBeInTheDocument();
  });

  it('starts on the saved profiles, with the form to create another one closed', () => {
    render(<ProfileManager profiles={[profile]} />);
    const create = screen.getByRole('heading', { name: 'Criar outro perfil' });
    expect(create.closest('details')).not.toHaveAttribute('open');
    expect(screen.getByRole('heading', { name: 'Frontend specialist' })).toBeInTheDocument();
    expect(screen.getByText('Frontend Engineer')).toBeInTheDocument();
  });

  it('renders a saved profile and disables deletion of the final profile', () => {
    render(<ProfileManager profiles={[profile]} />);
    fireEvent.click(screen.getByText('Frontend specialist'));
    expect(screen.getByRole('button', { name: 'Excluir perfil' })).toBeDisabled();
  });

  it('groups the filters into Obrigatório, Preferido and Excluir with the new settings', () => {
    render(<ProfileManager profiles={[]} />);
    const required = screen.getByRole('group', { name: 'Obrigatório' });
    expect(within(required).getByRole('textbox', { name: 'Cargos desejados' })).toBeInTheDocument();
    expect(
      within(required).getByLabelText('Cobertura mínima das competências obrigatórias (%)'),
    ).toHaveValue(50);
    expect(within(required).getByLabelText('Remoto de qualquer país')).toBeChecked();
    const seniority = screen.getByRole('group', { name: 'Senioridade' });
    expect(within(seniority).getByLabelText('Tech Lead')).not.toBeChecked();
    expect(within(seniority).getByText(/Só descarta vagas se você marcar/)).toBeInTheDocument();
    expect(
      within(seniority).getByRole('checkbox', { name: 'Descartar vagas de outra senioridade' }),
    ).not.toBeChecked();
    const preferred = screen.getByRole('group', { name: 'Preferido' });
    expect(within(preferred).getByLabelText('Competências preferenciais')).toBeInTheDocument();
    const excluded = screen.getByRole('group', { name: 'Excluir' });
    expect(within(excluded).getByLabelText('Competências excluídas')).toBeInTheDocument();
    expect(screen.getByText(/Front-end, Frontend e\s+Front end/)).toBeInTheDocument();
  });

  it('shows the impact of unsaved filters without saving them', async () => {
    preview.mockResolvedValue({
      status: 'success',
      message: 'Impacto calculado. Nada foi salvo.',
      impact: {
        activeJobs: 120,
        currentCompatible: 10,
        draftCompatible: 7,
        newlyCompatible: 1,
        noLongerCompatible: 4,
        discardReasons: [{ label: 'Vaga restrita a outro país', count: 5 }],
      },
    });
    render(<ProfileManager profiles={[profile]} />);
    fireEvent.click(screen.getByText('Frontend specialist'));
    const form = screen.getByRole('button', { name: 'Salvar alterações' }).closest('form')!;
    fireEvent.click(within(form).getByLabelText('Só remoto elegível para o Brasil'));
    fireEvent.click(within(form).getByRole('button', { name: 'Ver impacto' }));
    expect(await within(form).findByText(/Impacto nas 120 vagas ativas/)).toBeInTheDocument();
    expect(within(form).getByText(/7 de 120/)).toBeInTheDocument();
    expect(within(form).getByText(/\(hoje, com o perfil salvo: 10\)/)).toBeInTheDocument();
    expect(within(form).getByText('Deixariam de ser compatíveis: 4')).toBeInTheDocument();
    expect(within(form).getByText('Vaga restrita a outro país: 5')).toBeInTheDocument();
    const sent = preview.mock.calls[0]?.[1] as FormData;
    expect(sent.get('remoteScope')).toBe('brazil');
    expect(sent.get('id')).toBe(profile.id);
    // The unsaved edit is still there after the preview (the form is not reset).
    expect(within(form).getByLabelText('Só remoto elegível para o Brasil')).toBeChecked();
    // Editing after the calculation marks the result as stale instead of leaving it misleading.
    expect(within(form).queryByText(/Desatualizado/)).not.toBeInTheDocument();
    fireEvent.click(within(form).getByLabelText('Remoto de qualquer país'));
    expect(within(form).getByText(/Desatualizado: você mudou os filtros/)).toBeInTheDocument();
  });
});
