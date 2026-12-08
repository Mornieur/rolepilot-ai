import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { expect, test } from '@playwright/test';

import { createAccount, deleteAccount, seedManualJob, type Account } from './support/accounts';
import { e2eSecrets, fakeTelegramUrl } from './support/e2e-env';
import { readLocalSupabase } from './support/local-supabase';

// The real worker (/api/notifications/deliver) against the local database and a fake Telegram:
// every event must reach the chat linked by the owner of the event's profile, and nothing else.

function db() {
  const { apiUrl, serviceRoleKey } = readLocalSupabase();
  return createClient(apiUrl, serviceRoleKey, { auth: { persistSession: false } });
}
const check = <T>(result: { data: T; error: unknown }): NonNullable<T> => {
  if (result.error) throw result.error;
  if (result.data === null || result.data === undefined) throw new Error('no row returned');
  return result.data as NonNullable<T>;
};
/** For writes that return no rows. */
const must = (result: { error: unknown }) => {
  if (result.error) throw result.error;
};
const chat = () => String(900_000_000 + Math.floor(Math.random() * 99_000_000));

async function link(account: Account, chatId: string, linkedAt = new Date()) {
  must(
    await db()
      .from('telegram_links')
      .insert({
        user_id: account.userId,
        chat_id: Number(chatId),
        linked_at: linkedAt.toISOString(),
      }),
  );
}

async function event(profileId: string, jobId: string, createdAt = new Date()) {
  return check(
    await db()
      .from('job_notification_events')
      .insert({
        profile_id: profileId,
        job_id: jobId,
        event_type: 'new_eligible_job',
        status: 'pending',
        priority: 'good',
        deterministic_score: 75,
        created_at: createdAt.toISOString(),
      })
      .select('id')
      .single(),
  ).id as string;
}

async function statusOf(id: string) {
  return check(
    await db()
      .from('job_notification_events')
      .select('status, attempt_count, error_classification, channel')
      .eq('id', id)
      .single(),
  );
}

type Call = { chatId: string; text: string };
const calls = async (): Promise<Call[]> => (await fetch(`${fakeTelegramUrl}/calls`)).json();

const accounts: Account[] = [];
test.afterAll(async () => {
  for (const account of accounts) await deleteAccount(account);
});

test('each event reaches only the chat linked by the profile owner; unlinked and older events are skipped', async ({
  request,
}) => {
  const client = db();
  // The worker takes the 20 oldest pending events: leftovers from other local runs would crowd
  // this test out. The local database is disposable.
  must(
    await client
      .from('job_notification_events')
      .update({ status: 'skipped' })
      .eq('status', 'pending'),
  );
  await fetch(`${fakeTelegramUrl}/reset`, { method: 'POST' });

  const maria = await createAccount('route-maria');
  const flavia = await createAccount('route-flavia');
  const unlinked = await createAccount('route-unlinked');
  const relinked = await createAccount('route-relinked');
  const blocked = await createAccount('route-blocked');
  const admin = await createAccount('route-admin');
  accounts.push(maria, flavia, unlinked, relinked, blocked, admin);
  must(await client.from('app_users').update({ role: 'admin' }).eq('user_id', admin.userId));

  // Maria has two profiles; the second one owns its own manual job.
  const mariaSecond = check(
    await client
      .from('candidate_profiles')
      .insert({ user_id: maria.userId, name: 'Perfil E2E route-maria 2' })
      .select('id')
      .single(),
  ).id as string;
  const mariaSecondAccount = { ...maria, profileId: mariaSecond };

  const [mariaChat, flaviaChat, relinkedChat, adminChat] = [chat(), chat(), chat(), chat()];
  await link(maria, mariaChat);
  await link(flavia, flaviaChat);
  await link(relinked, relinkedChat);
  await link(blocked, '-1');
  await link(admin, adminChat);

  // One shared (collected) job seen by two accounts, plus manual jobs per profile.
  const company = check(await client.from('target_companies').select('id').limit(1).single());
  const shared = check(
    await client
      .from('jobs')
      .insert({
        provider: 'greenhouse',
        target_company_id: company.id,
        external_id: `e2e-route-${randomUUID()}`,
        title: 'Vaga compartilhada E2E',
        original_url: `https://boards.example.test/${randomUUID()}`,
      })
      .select('id')
      .single(),
  ).id as string;
  const job = (account: Account, title: string) =>
    seedManualJob(account, { title, company: 'Empresa E2E', description: 'Descrição E2E.' });

  const ids = {
    mariaShared: await event(maria.profileId, shared),
    mariaSecond: await event(mariaSecond, await job(mariaSecondAccount, 'Vaga do segundo perfil')),
    flaviaShared: await event(flavia.profileId, shared),
    flaviaManual: await event(flavia.profileId, await job(flavia, 'Vaga só da Flávia')),
    unlinked: await event(unlinked.profileId, await job(unlinked, 'Vaga sem vínculo')),
    beforeLink: await event(
      relinked.profileId,
      await job(relinked, 'Vaga anterior ao vínculo'),
      new Date(Date.now() - 60 * 60_000),
    ),
    blocked: await event(blocked.profileId, await job(blocked, 'Vaga de chat bloqueado')),
  };

  const deliver = () =>
    request.post('/api/notifications/deliver', {
      headers: { authorization: `Bearer ${e2eSecrets.worker}` },
    });
  const first = await deliver();
  expect(first.status()).toBe(200);
  expect(await first.json()).toMatchObject({ delivered: 4 });

  const sent = await calls();
  const to = (chatId: string) => sent.filter((call) => call.chatId === chatId);
  expect(to(mariaChat)).toHaveLength(2);
  expect(
    to(mariaChat)
      .map((call) => call.text)
      .join('\n'),
  ).toContain('Vaga do segundo perfil');
  expect(to(flaviaChat)).toHaveLength(2);
  expect(
    to(flaviaChat)
      .map((call) => call.text)
      .join('\n'),
  ).toContain('Vaga só da Flávia');
  // Flávia's jobs never reach Maria, and the admin receives nothing for other people's profiles.
  expect(
    to(mariaChat)
      .map((call) => call.text)
      .join('\n'),
  ).not.toContain('Vaga só da Flávia');
  expect(to(adminChat)).toHaveLength(0);
  expect(to(relinkedChat)).toHaveLength(0);

  for (const id of [ids.mariaShared, ids.mariaSecond, ids.flaviaShared, ids.flaviaManual])
    expect(await statusOf(id)).toMatchObject({ status: 'delivered', channel: 'telegram' });
  expect(await statusOf(ids.unlinked)).toMatchObject({
    status: 'skipped',
    error_classification: 'recipient_not_linked',
  });
  expect(await statusOf(ids.beforeLink)).toMatchObject({
    status: 'skipped',
    error_classification: 'created_before_link',
  });
  // A blocked chat is a delivery failure that stays retryable; it is never rerouted.
  expect(await statusOf(ids.blocked)).toMatchObject({
    status: 'pending',
    attempt_count: 1,
    error_classification: 'unauthorized',
  });

  // Unlinking stops future sends: a new event for Maria is skipped, and nothing is resent.
  must(await client.from('telegram_links').delete().eq('user_id', maria.userId));
  const afterUnlink = await event(maria.profileId, await job(maria, 'Vaga depois de desvincular'));
  await fetch(`${fakeTelegramUrl}/reset`, { method: 'POST' });
  const second = await deliver();
  expect(second.status()).toBe(200);
  expect(await statusOf(afterUnlink)).toMatchObject({
    status: 'skipped',
    error_classification: 'recipient_not_linked',
  });
  const resent = await calls();
  expect(resent.filter((call) => call.chatId !== '-1')).toHaveLength(0);
});

test('the worker refuses a request without its secret', async ({ request }) => {
  const response = await request.post('/api/notifications/deliver', {
    headers: { authorization: 'Bearer wrong' },
  });
  expect(response.status()).toBe(401);
});
