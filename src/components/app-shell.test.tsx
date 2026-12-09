import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const navigation = vi.hoisted(() => ({ pathname: '/' }));
vi.mock('next/navigation', () => ({ usePathname: () => navigation.pathname }));

import { activeHref, AppShell } from './app-shell';

const user = { email: 'pessoa@example.test', displayName: 'Flávia', role: 'user' as const };
const admin = { email: null, displayName: 'Maria', role: 'admin' as const };

describe('AppShell', () => {
  beforeEach(() => {
    navigation.pathname = '/';
    localStorage.clear();
    document.cookie = 'rolepilot-theme=; Max-Age=0; Path=/';
    document.cookie = 'rolepilot-sidebar=; Max-Age=0; Path=/';
    delete document.documentElement.dataset.theme;
  });

  it('shows no navigation before sign-in, only the theme switch', () => {
    render(
      <AppShell currentUser={null}>
        <main>Login</main>
      </AppShell>,
    );
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Caixa' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tema escuro' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByRole('main')).toHaveTextContent('Login');
  });

  it('provides grouped sidebar navigation, a skip link and a persisted theme', () => {
    render(
      <AppShell currentUser={user} logout={<button type="submit">Sair</button>}>
        <main>Page content</main>
      </AppShell>,
    );
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(within(nav).getByRole('link', { name: 'Visão geral' })).toHaveAttribute(
      'href',
      '/insights',
    );
    expect(within(nav).getByRole('link', { name: 'Avaliar vagas' })).toHaveAttribute(
      'href',
      '/jobs/evaluate',
    );
    expect(within(nav).getByRole('link', { name: 'Caixa' })).toHaveAttribute('href', '/inbox');
    expect(within(nav).getByRole('link', { name: 'Candidaturas' })).toHaveAttribute(
      'href',
      '/applications',
    );
    expect(within(nav).getByRole('list', { name: 'Oportunidades' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Configurações' })).toHaveAttribute(
      'href',
      '/settings',
    );
    expect(within(nav).getByRole('list', { name: 'Conta' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pular para o conteúdo' })).toHaveAttribute(
      'href',
      '#conteudo',
    );
    expect(screen.getByText('Flávia')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sair' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Tema escuro' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    // Persisted in a cookie, so the server renders the next page already in this theme.
    expect(document.cookie).toContain('rolepilot-theme=dark');
    expect(screen.getByRole('button', { name: 'Tema escuro' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('starts from the theme the server rendered and switches back to light', () => {
    render(<AppShell currentUser={null} initialTheme="dark" />);
    const toggle = screen.getByRole('button', { name: 'Tema escuro' });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(toggle);
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.cookie).toContain('rolepilot-theme=light');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
  });

  it('carries a choice saved by the previous version over to the cookie once', async () => {
    localStorage.setItem('rolepilot-theme', 'dark');
    render(<AppShell currentUser={null} />);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Tema escuro' })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    );
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.cookie).toContain('rolepilot-theme=dark');
    expect(localStorage.getItem('rolepilot-theme')).toBeNull();
  });

  it('marks only the most specific item as the current page', () => {
    navigation.pathname = '/jobs/manual';
    render(<AppShell currentUser={user} />);
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(within(nav).getByRole('link', { name: 'Adicionar vaga' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav).getByRole('link', { name: 'Vagas' })).not.toHaveAttribute('aria-current');
    expect(activeHref('/')).toBe('/');
    expect(activeHref('/jobs/123')).toBe('/jobs');
    expect(activeHref('/profiles/resume')).toBe('/profiles/resume');
    expect(activeHref('/settings')).toBe('/settings');
    expect(activeHref('/opportunities/abc')).toBeNull();
  });

  it('shows the admin-only links only to an admin, with the bell in the header', () => {
    const view = render(<AppShell currentUser={user} />);
    expect(screen.queryByRole('link', { name: 'Diagnóstico' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Notificações' })).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Análises' })).toBeInTheDocument();
    view.unmount();
    render(<AppShell currentUser={admin} />);
    expect(screen.getByRole('link', { name: 'Diagnóstico' })).toHaveAttribute(
      'href',
      '/insights/matching',
    );
    // The bell is a link in the header (banner), not an item of the sidebar navigation.
    const bell = within(screen.getByRole('banner')).getByRole('link', { name: 'Notificações' });
    expect(bell).toHaveAttribute('href', '/insights/notifications');
    expect(
      within(screen.getByRole('navigation', { name: 'Navegação principal' })).queryByRole('link', {
        name: 'Notificações',
      }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Administração')).toBeInTheDocument();
  });

  it('opens the small-screen menu as a dialog and closes it again', () => {
    vi.useFakeTimers();
    render(<AppShell currentUser={user} />);
    const button = screen.getByRole('button', { name: 'Menu' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    const dialog = screen.getByRole('dialog', { name: 'Menu' });
    expect(within(dialog).getByRole('link', { name: 'Candidaturas' })).toBeInTheDocument();
    expect(within(dialog).getByRole('list', { name: 'Oportunidades' })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Fechar menu' }));
    fireEvent(dialog, new Event('close'));
    expect(button).toHaveAttribute('aria-expanded', 'false');
    // The content stays during the exit transition, then leaves the DOM.
    expect(within(dialog).getByRole('link', { name: 'Candidaturas' })).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(250));
    expect(within(dialog).queryByRole('link', { name: 'Candidaturas' })).not.toBeInTheDocument();
    vi.useRealTimers();
  });

  it('collapses and expands the desktop sidebar with one button that keeps the focus', () => {
    render(<AppShell currentUser={user} />);
    const sidebar = document.getElementById('barra-lateral');
    expect(sidebar).not.toHaveAttribute('inert');
    expect(screen.queryByRole('button', { name: 'Expandir menu' })).not.toBeInTheDocument();

    const toggle = screen.getByRole('button', { name: 'Recolher menu' });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    toggle.focus();
    fireEvent.click(toggle);
    // Collapsed, the sidebar leaves the tab order and the accessibility tree.
    expect(sidebar).toHaveAttribute('inert');
    expect(document.cookie).toContain('rolepilot-sidebar=collapsed');
    expect(toggle).toHaveAccessibleName('Expandir menu');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveFocus();
    // The phone drawer keeps working while the desktop sidebar is collapsed.
    expect(screen.getByRole('button', { name: 'Menu' })).toBeInTheDocument();

    fireEvent.click(toggle);
    expect(sidebar).not.toHaveAttribute('inert');
    expect(document.cookie).toContain('rolepilot-sidebar=expanded');
    expect(toggle).toHaveAccessibleName('Recolher menu');
    expect(toggle).toHaveFocus();
  });

  it('starts collapsed when the server read that choice from the cookie, without moving focus', () => {
    render(<AppShell currentUser={user} initialSidebarCollapsed />);
    expect(document.getElementById('barra-lateral')).toHaveAttribute('inert');
    expect(screen.getByRole('button', { name: 'Expandir menu' })).not.toHaveFocus();
  });
});
