import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const dependencies = vi.hoisted(() => ({
  user: vi.fn(),
  profiles: vi.fn(),
  inbox: vi.fn(),
  profileSelector: vi.fn(),
  client: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/features/auth/server/user-client', () => ({
  getSupabaseUserClient: dependencies.client,
}));
vi.mock('@/features/auth/server/auth', () => ({
  requirePageUser: dependencies.user,
  AuthenticationRequiredError: class extends Error {},
  AuthorizationError: class extends Error {},
}));
vi.mock('@/features/profiles/server/load-profiles', () => ({
  loadCandidateProfiles: dependencies.profiles,
}));
vi.mock('@/features/opportunity-inbox/server/load-opportunity-inbox', () => ({
  loadOpportunityInbox: dependencies.inbox,
}));
vi.mock('@/features/opportunity-inbox/components/opportunity-inbox', () => ({
  OpportunityInbox: () => <div>Inbox carregado</div>,
}));
vi.mock('@/features/opportunity-inbox/components/inbox-profile-selector', () => ({
  InboxProfileSelector: (props: unknown) => {
    dependencies.profileSelector(props);
    return <div>Seletor de perfil</div>;
  },
}));
import InboxPage from './page';

const profile = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Maria',
  desiredRoles: [],
  acceptedSeniorities: [],
  requiredSkills: [],
  preferredSkills: [],
  excludedSkills: [],
  acceptedWorkModels: [],
  locations: [],
};
const otherProfile = { ...profile, id: '22222222-2222-4222-8222-222222222222', name: 'Flávia' };
describe('InboxPage authorization boundary', () => {
  beforeEach(() => {
    dependencies.user.mockReset().mockResolvedValue({ id: 'user-1', role: 'user' });
    dependencies.profiles.mockReset().mockResolvedValue({ profiles: [profile], error: null });
    dependencies.inbox.mockReset().mockResolvedValue({
      opportunities: [],
      summary: { compatible: 0, new: 0, saved: 0, excellent: 0 },
    });
    dependencies.profileSelector.mockReset();
    dependencies.client.mockReset().mockResolvedValue('client');
  });
  it('loads only a selected profile from the authorized list', async () => {
    render(await InboxPage({ searchParams: Promise.resolve({ profileId: profile.id }) }));
    expect(dependencies.inbox).toHaveBeenCalledWith(profile, expect.any(Date), 'client');
    expect(screen.getByText('Inbox carregado')).toBeInTheDocument();
  });
  it('passes only serializable profile data to the interactive selector boundary', async () => {
    render(await InboxPage({ searchParams: Promise.resolve({ profileId: profile.id }) }));
    expect(dependencies.profileSelector).toHaveBeenCalledWith({
      profiles: [{ id: profile.id, name: profile.name }],
      profileId: profile.id,
    });
  });
  it('does not load or reveal an unauthorized profile id', async () => {
    render(await InboxPage({ searchParams: Promise.resolve({ profileId: otherProfile.id }) }));
    expect(dependencies.inbox).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Perfil indisponível.');
  });
  it('contains a loader failure in the content region and keeps the profile selector', async () => {
    dependencies.inbox.mockRejectedValue(Object.assign(new Error('x'), { code: '57014' }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(await InboxPage({ searchParams: Promise.resolve({ profileId: profile.id }) }));
    expect(screen.getByRole('alert')).toHaveTextContent('a Caixa de oportunidades');
    expect(screen.getByText(/Código: 57014/)).toBeInTheDocument();
    expect(screen.getByText('Seletor de perfil')).toBeInTheDocument();
    expect(screen.queryByText('Inbox carregado')).not.toBeInTheDocument();
  });
});
