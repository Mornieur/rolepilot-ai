'use client';

import Link from 'next/link';
import { Button } from '@feitoza-ui/core';
import { useEffect, useState } from 'react';

type Theme = 'light' | 'dark';
const key = 'rolepilot-theme';

export function AppShell({
  children,
  currentUser,
  logout,
}: {
  children?: React.ReactNode;
  currentUser?: { email: string | null; role: 'admin' | 'user'; displayName: string | null } | null;
  logout?: React.ReactNode;
}) {
  const [theme, setTheme] = useState<Theme>('light');
  useEffect(() => {
    const saved = localStorage.getItem(key) as Theme | null;
    const next =
      saved ?? (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    queueMicrotask(() => setTheme(next));
    document.documentElement.dataset.theme = next;
    document.documentElement.classList.toggle('dark', next === 'dark');
  }, []);
  function toggle() {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    localStorage.setItem(key, next);
    document.documentElement.dataset.theme = next;
    document.documentElement.classList.toggle('dark', next === 'dark');
  }
  return (
    <>
      <header className="border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-950">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <Link href="/" className="font-semibold text-slate-900 dark:text-slate-100">
            RolePilot AI
          </Link>
          <nav
            aria-label="Navegação principal"
            className="flex flex-wrap items-center gap-3 text-sm"
          >
            <Link href="/">Início</Link>
            <Link href="/profiles">Perfis</Link>
            <Link href="/profiles/resume">Currículo</Link>
            <Link href="/companies">Empresas</Link>
            <Link href="/jobs">Vagas</Link>
            <Link href="/inbox">Caixa</Link>
            <Link href="/jobs/evaluate">Avaliar vagas</Link>
            <Link href="/jobs/manual">Adicionar vaga</Link>
            <Link href="/insights">Insights</Link>
            {currentUser?.role === 'admin' && <Link href="/insights/matching">Diagnóstico</Link>}
            {currentUser?.role === 'admin' && (
              <Link href="/insights/notifications">Notificações</Link>
            )}
            {currentUser && (
              <span className="text-slate-600 dark:text-slate-300">
                {currentUser.displayName ?? currentUser.email}{' '}
                {currentUser.role === 'admin' ? '(admin)' : ''}
              </span>
            )}
            {currentUser && logout}
            <Button
              type="button"
              variant="secondary"
              aria-pressed={theme === 'dark'}
              aria-label={`Mudar para tema ${theme === 'light' ? 'escuro' : 'claro'}`}
              onClick={toggle}
            >
              Tema: {theme === 'light' ? 'claro' : 'escuro'}
            </Button>
          </nav>
        </div>
      </header>
      {children}
    </>
  );
}
