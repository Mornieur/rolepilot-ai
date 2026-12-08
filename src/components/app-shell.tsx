'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { persistSidebarCollapsed } from '@/lib/sidebar';
import { applyTheme, parseTheme, themeCookie, type Theme } from '@/lib/theme';

type CurrentUser = { email: string | null; role: 'admin' | 'user'; displayName: string | null };
type NavItem = { href: string; label: string; icon: keyof typeof icons; adminOnly?: boolean };
type NavGroup = { id: string; title: string | null; items: NavItem[] };

const groups: NavGroup[] = [
  { id: 'nav-inicio', title: null, items: [{ href: '/', label: 'Início', icon: 'home' }] },
  {
    id: 'nav-oportunidades',
    title: 'Oportunidades',
    items: [
      { href: '/inbox', label: 'Caixa', icon: 'inbox' },
      { href: '/jobs/evaluate', label: 'Avaliar vagas', icon: 'scale' },
      { href: '/jobs', label: 'Vagas', icon: 'briefcase' },
      { href: '/jobs/manual', label: 'Adicionar vaga', icon: 'plus' },
    ],
  },
  {
    id: 'nav-acompanhamento',
    title: 'Acompanhamento',
    items: [{ href: '/applications', label: 'Candidaturas', icon: 'send' }],
  },
  {
    id: 'nav-perfil',
    title: 'Seu perfil',
    items: [
      { href: '/profiles', label: 'Perfis', icon: 'user' },
      { href: '/profiles/resume', label: 'Currículo', icon: 'file' },
      { href: '/companies', label: 'Empresas', icon: 'building' },
    ],
  },
  {
    id: 'nav-analises',
    title: 'Análises',
    items: [
      { href: '/insights', label: 'Visão geral', icon: 'chart' },
      { href: '/insights/matching', label: 'Diagnóstico', icon: 'gauge', adminOnly: true },
      { href: '/insights/notifications', label: 'Notificações', icon: 'bell', adminOnly: true },
    ],
  },
  {
    id: 'nav-conta',
    title: 'Conta',
    items: [{ href: '/settings', label: 'Configurações', icon: 'settings' }],
  },
];

const allHrefs = groups.flatMap((group) => group.items.map((item) => item.href));

/** The most specific item wins: on /jobs/manual only "Adicionar vaga" is current, not "Vagas". */
export function activeHref(pathname: string | null) {
  if (!pathname) return null;
  return (
    allHrefs
      .filter((href) =>
        href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`),
      )
      .sort((a, b) => b.length - a.length)[0] ?? null
  );
}

const icons = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  inbox: 'M3 13h5l1.5 3h5L16 13h5M5 5h14l2 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6z',
  scale: 'M12 3v18M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0zM8 21h8',
  briefcase:
    'M4 7h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zM9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18',
  plus: 'M12 5v14M5 12h14',
  send: 'M21 3 10 14M21 3l-7 18-4-7-7-4z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  file: 'M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zM14 3v5h5M9 13h6M9 17h6',
  building:
    'M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16M15 9h4a1 1 0 0 1 1 1v11M8 8h3M8 12h3M8 16h3M2 21h20',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  gauge: 'M12 14l4-4M3.5 17a9 9 0 1 1 17 0',
  bell: 'M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21a2 2 0 0 0 4 0',
  settings:
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'M6 6l12 12M18 6 6 18',
  sidebar: 'M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM9 4v16',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
} as const;

function Icon({ name, className = 'h-5 w-5' }: { name: keyof typeof icons; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      <path d={icons[name]} />
    </svg>
  );
}

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-cyan-300 dark:focus-visible:ring-offset-slate-950';

const systemTheme = (): Theme =>
  window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

/**
 * The server already rendered <html data-theme> from the cookie (see src/lib/theme.ts). Without a
 * saved choice the page follows the system in CSS; this hook only learns which one it is, for the
 * switch's pressed state.
 */
function useTheme(initialTheme: Theme | null) {
  const [theme, setTheme] = useState<Theme | null>(initialTheme);
  useEffect(() => {
    if (initialTheme) return;
    // Before the cookie, the choice was kept in localStorage: carry it over once.
    const legacy = parseTheme(localStorage.getItem(themeCookie));
    localStorage.removeItem(themeCookie);
    if (legacy) applyTheme(legacy);
    queueMicrotask(() => setTheme(legacy ?? systemTheme()));
  }, [initialTheme]);
  function toggle() {
    const next = (theme ?? systemTheme()) === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    setTheme(next);
  }
  return { theme, toggle };
}

function ThemeButton({
  theme,
  toggle,
  compact = false,
}: ReturnType<typeof useTheme> & { compact?: boolean }) {
  // A toggle with a stable name ("Tema escuro") and its state in aria-pressed, so the visible text
  // is always part of the accessible name.
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={theme === 'dark'}
      aria-label={compact ? 'Tema escuro' : undefined}
      title={compact ? 'Tema escuro' : undefined}
      className={`inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 aria-pressed:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 dark:aria-pressed:border-cyan-400/60 dark:aria-pressed:bg-slate-800 ${focusRing}`}
    >
      <Icon name="moon" className="h-4 w-4" />
      {!compact && <span>Tema escuro</span>}
    </button>
  );
}

function Brand() {
  return (
    <Link
      href="/"
      className={`inline-flex items-center gap-2 rounded-md font-semibold tracking-tight text-slate-900 dark:text-slate-100 ${focusRing}`}
    >
      <span
        aria-hidden="true"
        className="grid h-8 w-8 place-items-center rounded-lg bg-sky-700 text-sm font-bold text-white dark:bg-cyan-400 dark:text-slate-950"
      >
        RP
      </span>
      RolePilot AI
    </Link>
  );
}

function NavLinks({
  currentUser,
  onNavigate,
  idSuffix = '',
}: {
  currentUser: CurrentUser;
  onNavigate?: () => void;
  idSuffix?: string;
}) {
  const current = activeHref(usePathname());
  return (
    <nav aria-label="Navegação principal" className="flex-1 overflow-y-auto px-3 py-4">
      {groups.map((group) => {
        const items = group.items.filter((item) => !item.adminOnly || currentUser.role === 'admin');
        if (!items.length) return null;
        // The drawer and the sidebar can both be in the DOM: keep their ids distinct.
        const headingId = group.title ? `${group.id}${idSuffix}` : undefined;
        return (
          <div key={group.id} className="mb-4 last:mb-0">
            {group.title && (
              <p
                id={headingId}
                className="mb-1 px-3 text-xs font-semibold tracking-wider text-slate-600 uppercase dark:text-slate-400"
              >
                {group.title}
              </p>
            )}
            <ul className="grid gap-0.5" aria-labelledby={headingId}>
              {items.map((item) => {
                const active = item.href === current;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? 'page' : undefined}
                      className={`group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium lg:py-1.5 transition-colors ${focusRing} ${
                        active
                          ? 'bg-sky-50 text-sky-800 shadow-[inset_3px_0_0_0] shadow-sky-600 dark:bg-cyan-400/10 dark:text-cyan-200 dark:shadow-cyan-300'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white'
                      }`}
                    >
                      <Icon
                        name={item.icon}
                        className={`h-5 w-5 ${active ? '' : 'text-slate-500 group-hover:text-current dark:text-slate-400'}`}
                      />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function AccountFooter({
  currentUser,
  logout,
  theme,
}: {
  currentUser: CurrentUser;
  logout?: React.ReactNode;
  theme: ReturnType<typeof useTheme>;
}) {
  const name = currentUser.displayName ?? currentUser.email ?? 'Sua conta';
  return (
    <div className="border-t border-slate-200 p-4 dark:border-slate-800">
      <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100" title={name}>
        {name}
      </p>
      {currentUser.role === 'admin' && (
        <p className="text-xs text-slate-500 dark:text-slate-400">Administração</p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <ThemeButton {...theme} />
        {logout}
      </div>
    </div>
  );
}

export function AppShell({
  children,
  currentUser,
  logout,
  initialTheme = null,
  initialSidebarCollapsed = false,
}: {
  children?: React.ReactNode;
  currentUser?: CurrentUser | null;
  logout?: React.ReactNode;
  initialTheme?: Theme | null;
  /** Desktop only, from the cookie (src/lib/sidebar.ts). */
  initialSidebarCollapsed?: boolean;
}) {
  const theme = useTheme(initialTheme);
  const [collapsed, setCollapsed] = useState(initialSidebarCollapsed);
  const collapseButton = useRef<HTMLButtonElement>(null);
  const expandButton = useRef<HTMLButtonElement>(null);
  // Move focus to the control that replaces the one just pressed, never on first render.
  const focusAfterToggle = useRef(false);
  useEffect(() => {
    if (!focusAfterToggle.current) return;
    focusAfterToggle.current = false;
    (collapsed ? expandButton : collapseButton).current?.focus();
  }, [collapsed]);
  const dialog = useRef<HTMLDialogElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();

  // After choosing a page in the drawer, focus goes to the content instead of the Menu button.
  const navigated = useRef(false);

  // Navigating from the drawer closes it.
  useEffect(() => {
    dialog.current?.close?.();
  }, [pathname]);

  // The drawer only exists below the lg breakpoint: widening the window closes it.
  useEffect(() => {
    const wide = window.matchMedia?.('(min-width: 1024px)');
    if (!wide) return;
    const onChange = () => {
      if (wide.matches) dialog.current?.close?.();
    };
    wide.addEventListener?.('change', onChange);
    return () => wide.removeEventListener?.('change', onChange);
  }, []);

  // Signed-out pages (login, password reset) show no navigation: only the theme switch.
  if (!currentUser)
    return (
      <>
        <div className="fixed top-3 right-3 z-40">
          <ThemeButton {...theme} compact />
        </div>
        {children}
      </>
    );

  function openMenu() {
    setMenuOpen(true);
    const element = dialog.current;
    if (element?.showModal) element.showModal();
    else element?.setAttribute('open', '');
  }
  const closeMenu = () => dialog.current?.close?.();
  function toggleSidebar(next: boolean) {
    persistSidebarCollapsed(next);
    focusAfterToggle.current = true;
    setCollapsed(next);
  }

  return (
    <div className={`min-h-screen lg:flex ${collapsed ? 'lg:flex-col' : ''}`}>
      <a
        href="#conteudo"
        className="sr-only z-50 rounded-md bg-white px-4 py-2 text-sm font-medium text-slate-900 focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:ring-2 focus:ring-sky-500 dark:bg-slate-900 dark:text-slate-100"
      >
        Pular para o conteúdo
      </a>

      {/* Wide screens: a fixed sidebar that can be collapsed; the content then takes the width. */}
      <aside
        id="barra-lateral"
        aria-label="Menu lateral"
        className={`hidden border-r border-slate-200 bg-white lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col dark:border-slate-800 dark:bg-slate-950 ${collapsed ? '' : 'lg:flex'}`}
      >
        <div className="flex h-16 items-center justify-between gap-2 pr-3 pl-5">
          <Brand />
          <button
            ref={collapseButton}
            type="button"
            onClick={() => toggleSidebar(true)}
            aria-label="Recolher menu"
            aria-controls="barra-lateral"
            aria-expanded="true"
            title="Recolher menu"
            className={`rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white ${focusRing}`}
          >
            <Icon name="sidebar" />
          </button>
        </div>
        <NavLinks currentUser={currentUser} />
        <AccountFooter currentUser={currentUser} logout={logout} theme={theme} />
      </aside>

      {/* Small screens: a top bar and a drawer. Wide screens with the sidebar collapsed keep the
          same bar, with the button that expands the sidebar again. */}
      <div
        className={`sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90 ${collapsed ? 'lg:w-full lg:justify-start lg:px-5' : 'lg:hidden'}`}
      >
        {collapsed && (
          <button
            ref={expandButton}
            type="button"
            onClick={() => toggleSidebar(false)}
            aria-controls="barra-lateral"
            aria-expanded="false"
            className={`hidden items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 lg:inline-flex dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 ${focusRing}`}
          >
            <Icon name="sidebar" />
            Expandir menu
          </button>
        )}
        <Brand />
        <button
          ref={menuButton}
          type="button"
          onClick={openMenu}
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          className={`inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 lg:hidden dark:border-slate-700 dark:text-slate-200 ${focusRing}`}
        >
          <Icon name="menu" />
          Menu
        </button>
      </div>
      <dialog
        ref={dialog}
        aria-label="Menu"
        onClose={() => {
          setMenuOpen(false);
          if (navigated.current) document.getElementById('conteudo')?.focus();
          else menuButton.current?.focus();
          navigated.current = false;
        }}
        // A click on the backdrop lands on the dialog element itself.
        onClick={(event) => {
          if (event.target === event.currentTarget) closeMenu();
        }}
        className="m-0 h-full max-h-none w-[min(20rem,85vw)] lg:hidden max-w-none border-r border-slate-200 bg-white p-0 text-slate-900 backdrop:bg-slate-950/60 backdrop:backdrop-blur-sm dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
      >
        {menuOpen && (
          <div className="flex h-full flex-col">
            <div className="flex h-14 items-center justify-between px-4">
              <Brand />
              <button
                type="button"
                onClick={closeMenu}
                aria-label="Fechar menu"
                className={`rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 ${focusRing}`}
              >
                <Icon name="close" />
              </button>
            </div>
            <NavLinks
              currentUser={currentUser}
              idSuffix="-menu"
              onNavigate={() => {
                navigated.current = true;
                closeMenu();
              }}
            />
            <AccountFooter currentUser={currentUser} logout={logout} theme={theme} />
          </div>
        )}
      </dialog>

      <div id="conteudo" tabIndex={-1} className="min-w-0 flex-1 outline-none">
        {children}
      </div>
    </div>
  );
}
