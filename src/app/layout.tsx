import type { Metadata } from 'next';
import './globals.css';
import { StyledComponentsRegistry } from '@/lib/styled-components-registry';
import { AppShell } from '@/components/app-shell';
import { getCurrentUser } from '@/features/auth/server/auth';
import { LogoutButton } from '@/features/auth/components/logout-button';

export const metadata: Metadata = {
  title: 'RolePilot AI',
  description: 'Vagas, candidaturas e acompanhamento por perfil.',
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className="h-full">
      <body className="min-h-full flex flex-col">
        <StyledComponentsRegistry>
          <AppShell currentUser={await getCurrentUser()} logout={<LogoutButton />}>
            {children}
          </AppShell>
        </StyledComponentsRegistry>
      </body>
    </html>
  );
}
