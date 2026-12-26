'use client';

import Link, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { iconButton, outlineButton } from '@/components/button-styles';
import { Spinner } from '@/components/feitoza-ui';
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
    ],
  },
  {
    id: 'nav-conta',
    title: 'Conta',
    items: [{ href: '/settings', label: 'Configurações', icon: 'settings' }],
  },
];

/** Admin only, as the bell in the header's top-right corner. */
const notificationsHref = '/insights/notifications';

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
  sidebarCollapse:
    'M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM9 4v16M16 9l-3 3 3 3',
  sidebarExpand:
    'M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM9 4v16M13 9l3 3-3 3',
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

const focusRing = 'focus-ring';

/**
 * Shown inside a menu link while its navigation is still waiting for the server (slow network,
 * or prefetch not finished). Most routes commit at once to their loading.tsx; this covers the
 * gap before that. Decorative: the destination's loading state carries the status message.
 * Fades in after 150 ms so fast navigations do not flash it.
 */
function NavPendingHint() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden="true"
      data-pending={pending || undefined}
      className="ml-auto inline-flex opacity-0 transition-opacity delay-150 duration-150 data-pending:opacity-100"
    >
      {pending && <Spinner decorative size="sm" tone="inherit" />}
    </span>
  );
}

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
      className={`${outlineButton} aria-pressed:border-primary-line aria-pressed:bg-primary-subtle`}
    >
      <Icon name="moon" className="h-4 w-4" />
      {!compact && <span>Tema escuro</span>}
    </button>
  );
}

/** The approved RP monogram (src/app/icon.svg), in the brand tokens: the same in both themes. */
function Monogram({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 64 64"
      className={`shrink-0 ${className}`}
    >
      <rect width="64" height="64" rx="15" className="fill-brand" />
      <path
        className="fill-on-brand"
        fillRule="evenodd"
        d="M13 15h16c8 0 13 5 13 12 0 6-4 10-9 11l11 13H33L23 38h-2l-1 9h-9zm9 8-1 8h7c3 0 5-2 5-4 0-3-2-4-5-4zM42 21h2c8 0 13 5 13 12s-5 12-13 12h-4l-6-7h10c3 0 5-2 5-5s-2-5-5-5h-1c0-3 0-5-1-7z"
      />
    </svg>
  );
}

function Brand() {
  return (
    <Link
      href="/"
      className={`inline-flex items-center gap-2.5 rounded-md text-[17px] font-semibold tracking-tight text-fg ${focusRing}`}
    >
      <Monogram />
      RolePilot AI
    </Link>
  );
}

function NotificationsLink() {
  const current = usePathname() === notificationsHref;
  return (
    <Link
      href={notificationsHref}
      aria-label="Notificações"
      title="Notificações"
      aria-current={current ? 'page' : undefined}
      className={`${iconButton} aria-[current=page]:bg-primary-subtle aria-[current=page]:text-fg`}
    >
      <Icon name="bell" />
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
  const renderGroups = (shown: typeof groups) =>
    shown.map((group) => {
      const items = group.items.filter((item) => !item.adminOnly || currentUser.role === 'admin');
      if (!items.length) return null;
      // The drawer and the sidebar can both be in the DOM: keep their ids distinct.
      const headingId = group.title ? `${group.id}${idSuffix}` : undefined;
      return (
        <div key={group.id} className="mb-4 last:mb-0">
          {group.title && (
            <p
              id={headingId}
              className={`mb-1 px-3 text-xs font-semibold tracking-wider text-fg-subtle uppercase ${group.id === 'nav-conta' ? 'sr-only' : ''}`}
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
                    className={`group flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 ${focusRing} ${
                      active
                        ? 'bg-primary-subtle text-fg'
                        : 'text-fg-muted hover:bg-surface-sunken hover:text-fg active:bg-secondary-hover'
                    }`}
                  >
                    <Icon
                      name={item.icon}
                      className={`h-5 w-5 ${active ? 'text-primary' : 'text-fg-subtle group-hover:text-current'}`}
                    />
                    {item.label}
                    <NavPendingHint />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      );
    });
  // Settings (where Telegram is linked) never scrolls out of sight on a short window.
  const pinned = groups.filter((group) => group.id === 'nav-conta');
  return (
    <nav aria-label="Navegação principal" className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
        {renderGroups(groups.filter((group) => !pinned.includes(group)))}
      </div>
      <div className="border-t border-line px-3 py-2">{renderGroups(pinned)}</div>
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
    <div className="border-t border-line p-4">
      <p className="truncate text-sm font-medium text-fg" title={name}>
        {name}
      </p>
      {currentUser.role === 'admin' && <p className="text-xs text-fg-subtle">Administração</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <ThemeButton {...theme} />
        {logout}
      </div>
    </div>
  );
}

/** Matches the drawer's exit transition in globals.css (.drawer). */
const drawerExitMs = 200;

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
  const dialog = useRef<HTMLDialogElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  // `menuOpen` is the state the Menu button announces; the drawer's content stays mounted a little
  // longer after closing, so its exit transition shows the menu instead of an empty panel.
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuMounted, setMenuMounted] = useState(false);
  const unmountTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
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

  useEffect(() => () => clearTimeout(unmountTimer.current), []);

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
    clearTimeout(unmountTimer.current);
    setMenuMounted(true);
    setMenuOpen(true);
    const element = dialog.current;
    if (element?.showModal) element.showModal();
    else element?.setAttribute('open', '');
  }
  const closeMenu = () => dialog.current?.close?.();
  function toggleSidebar() {
    // The same button stays under the pointer and keeps the focus; only its name and icon change.
    persistSidebarCollapsed(!collapsed);
    setCollapsed(!collapsed);
  }

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#conteudo"
        className="sr-only z-50 rounded-md bg-surface px-4 py-2 text-sm font-medium text-fg focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus-ring"
      >
        Pular para o conteúdo
      </a>

      {/* One header at every width, as in the approved board: the menu control and the brand on
          the left, the admin bell on the right. */}
      <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b border-line bg-chrome px-3 sm:px-4">
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
          title={collapsed ? 'Expandir menu' : 'Recolher menu'}
          aria-controls="barra-lateral"
          aria-expanded={!collapsed}
          className={`${iconButton} max-lg:hidden`}
        >
          <Icon name={collapsed ? 'sidebarExpand' : 'sidebarCollapse'} />
        </button>
        <button
          ref={menuButton}
          type="button"
          onClick={openMenu}
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          className={`${outlineButton} lg:hidden`}
        >
          <Icon name="menu" />
          Menu
        </button>
        <Brand />
        <div className="ml-auto flex items-center gap-1">
          {currentUser.role === 'admin' && <NotificationsLink />}
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* Wide screens: a sidebar that slides closed (width and visibility, 200 ms; instant with
            reduced motion). Collapsed, it is invisible and inert, so it leaves the tab order. */}
        <aside
          id="barra-lateral"
          aria-label="Menu lateral"
          inert={collapsed}
          data-collapsed={collapsed}
          className={`sticky top-16 hidden h-[calc(100vh-4rem)] shrink-0 overflow-hidden border-line bg-chrome transition-[width,visibility] duration-200 ease-out lg:block ${
            collapsed ? 'invisible w-0 border-r-0' : 'visible w-64 border-r'
          }`}
        >
          <div className="flex h-full w-64 flex-col">
            <NavLinks currentUser={currentUser} />
            <AccountFooter currentUser={currentUser} logout={logout} theme={theme} />
          </div>
        </aside>

        <div id="conteudo" tabIndex={-1} className="min-w-0 flex-1 outline-none">
          {children}
        </div>
      </div>

      {/* Small screens: a drawer that slides in and out (globals.css, .drawer). */}
      <dialog
        ref={dialog}
        aria-label="Menu"
        onClose={() => {
          setMenuOpen(false);
          unmountTimer.current = setTimeout(() => setMenuMounted(false), drawerExitMs);
          if (navigated.current) document.getElementById('conteudo')?.focus();
          else menuButton.current?.focus();
          navigated.current = false;
        }}
        // A click on the backdrop lands on the dialog element itself.
        onClick={(event) => {
          if (event.target === event.currentTarget) closeMenu();
        }}
        className="drawer m-0 h-full max-h-none w-[min(20rem,85vw)] max-w-none border-r border-line bg-chrome p-0 text-fg lg:hidden"
      >
        {menuMounted && (
          <div className="flex h-full flex-col">
            <div className="flex h-16 items-center justify-between border-b border-line px-3">
              <Brand />
              <button
                type="button"
                onClick={closeMenu}
                aria-label="Fechar menu"
                className={iconButton}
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
    </div>
  );
}
