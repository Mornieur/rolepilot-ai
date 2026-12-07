import { execSync } from 'node:child_process';

export type LocalSupabase = { apiUrl: string; anonKey: string; serviceRoleKey: string };

const localHosts = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

/**
 * The E2E suite only ever talks to a disposable local Supabase stack (`npx supabase start`).
 * It refuses any other host so a production URL or key can never be used by accident.
 */
export function readLocalSupabase(): LocalSupabase {
  if (process.env.E2E_SUPABASE_URL) {
    return assertLocal({
      apiUrl: process.env.E2E_SUPABASE_URL,
      anonKey: process.env.E2E_SUPABASE_ANON_KEY ?? '',
      serviceRoleKey: process.env.E2E_SUPABASE_SERVICE_ROLE_KEY ?? '',
    });
  }
  let output: string;
  try {
    output = execSync('npx supabase status -o json', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    const detail = String((error as { stderr?: string }).stderr ?? '').trim();
    throw new Error(
      `Local Supabase is not running. Start Docker and run \`npm run db:start\` before \`npm run test:e2e\`.\n${detail}`,
    );
  }
  const status = JSON.parse(
    output.slice(output.indexOf('{'), output.lastIndexOf('}') + 1),
  ) as Record<string, string>;
  const local = assertLocal({
    apiUrl: status.API_URL,
    anonKey: status.ANON_KEY,
    serviceRoleKey: status.SERVICE_ROLE_KEY,
  });
  // Workers and the web server inherit these, so the CLI runs once per invocation.
  process.env.E2E_SUPABASE_URL = local.apiUrl;
  process.env.E2E_SUPABASE_ANON_KEY = local.anonKey;
  process.env.E2E_SUPABASE_SERVICE_ROLE_KEY = local.serviceRoleKey;
  return local;
}

function assertLocal(config: LocalSupabase): LocalSupabase {
  const host = new URL(config.apiUrl).hostname;
  if (!localHosts.has(host)) throw new Error(`E2E refuses non-local Supabase host: ${host}`);
  if (!config.anonKey || !config.serviceRoleKey) throw new Error('Local Supabase keys missing.');
  return config;
}
