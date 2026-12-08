import { Alert } from '@/components/feitoza-ui';
import { PageContainer, PageContent, PageHeader } from '@/components/page-layout';
import { requirePageUser } from '@/features/auth/server/auth';
import { TelegramLinkPanel } from '@/features/telegram-link/components/telegram-link-panel';
import { getTelegramLinkStatus } from '@/features/telegram-link/server/links';
import type { TelegramLinkStatus } from '@/features/telegram-link/types';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const currentUser = await requirePageUser();
  let status: TelegramLinkStatus | null = null;
  try {
    status = await getTelegramLinkStatus(currentUser.id);
  } catch {
    status = null;
  }
  return (
    <PageContainer>
      <PageContent>
        <PageHeader
          title="Configurações"
          description="Escolha como o RolePilot avisa você sobre novas vagas."
        />
        {status ? (
          <TelegramLinkPanel initialStatus={status} />
        ) : (
          <Alert className="mt-8" variant="danger" title="Telegram indisponível">
            Não foi possível carregar o estado do Telegram.{' '}
            <a href="/settings" className="font-medium underline underline-offset-4">
              Recarregar a página
            </a>
          </Alert>
        )}
      </PageContent>
    </PageContainer>
  );
}
