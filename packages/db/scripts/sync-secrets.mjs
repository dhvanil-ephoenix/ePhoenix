// Writes the two Vault secrets the publishing engine needs, so pg_net can tell
// the public site to drop its caches after a publish:
//
//   revalidate_url     where apply_publish() POSTs {tags}
//   revalidate_secret  sent as the x-revalidate-secret header
//
// Run after `pnpm db:reset` (a reset empties Vault):
//
//   pnpm --filter @ephoenix/db db:secrets
//
// Inputs (apps/web/.env.local, or the environment):
//   REVALIDATE_SECRET        required, the same value the web app checks
//   LEAD_SUBMIT_SECRET       required, the same value the web app sends to submit_lead()
//   NEXT_PUBLIC_SITE_URL     the web app origin, default http://localhost:3101
//   REVALIDATE_TARGET_URL    optional full override of revalidate_url
//   NEXT_PUBLIC_SITE_ENV     'production' turns on IndexNow pings (site_env)
//
// Inputs (apps/admin/.env.local, or the environment):
//   LEAD_NOTIFY_SECRET       shared with the admin's /api/hooks/lead
//   ADMIN_URL                the admin origin, default http://localhost:3100
//   LEAD_NOTIFY_TARGET_URL   optional full override of lead_notify_url
//
// pg_net runs inside the database container, where "localhost" is the
// container itself. A localhost site URL is therefore rewritten to
// host.docker.internal. On Linux that name only resolves when the container
// has a host-gateway entry, so the script checks it inside the container and
// falls back to the container network's gateway IP (the Docker host).
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const dbDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(dbDir, '..', '..');
const webEnvFile = path.join(repoRoot, 'apps', 'web', '.env.local');
const adminEnvFile = path.join(repoRoot, 'apps', 'admin', '.env.local');
const DB_CONTAINER = 'supabase_db_ephoenix';

function readEnvFile(file) {
  if (!existsSync(file)) return {};
  const out = {};
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    out[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return out;
}

function fail(message) {
  console.error(`db:secrets: ${message}`);
  process.exit(1);
}

/**
 * Runs a command and returns its stdout. `shell` is for npm-installed CLIs: on Windows their
 * node_modules/.bin entry is a .cmd shim that only a shell resolves. Leave it off when an argument
 * holds spaces (the shell would split it).
 */
function run(cmd, args, { shell = false } = {}) {
  return execFileSync(cmd, args, {
    cwd: dbDir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    shell
  });
}

/** True when the database container can resolve host.docker.internal. */
function containerResolvesDockerHost() {
  try {
    run('docker', ['exec', DB_CONTAINER, 'getent', 'hosts', 'host.docker.internal']);
    return true;
  } catch {
    return false;
  }
}

/** The gateway IP of the database container's network (the Docker host). */
function containerGateway() {
  try {
    const out = run('docker', [
      'inspect',
      '-f',
      '{{range .NetworkSettings.Networks}}{{.Gateway}} {{end}}',
      DB_CONTAINER
    ]);
    return out.trim().split(/\s+/).find(Boolean) ?? null;
  } catch {
    return null;
  }
}

function targetUrl(siteUrl, override, route = '/api/revalidate') {
  if (override) return new URL(override).toString();
  const url = new URL(route, siteUrl);
  if (['localhost', '127.0.0.1', '0.0.0.0'].includes(url.hostname)) {
    if (containerResolvesDockerHost()) {
      url.hostname = 'host.docker.internal';
    } else {
      const gateway = containerGateway();
      if (!gateway) {
        fail(
          `the database container cannot reach the host: host.docker.internal does not resolve in ${DB_CONTAINER} and no gateway was found. Set REVALIDATE_TARGET_URL.`
        );
      }
      console.warn(
        `db:secrets: host.docker.internal does not resolve in ${DB_CONTAINER}; using the Docker gateway ${gateway}.`
      );
      url.hostname = gateway;
    }
  }
  return url.toString();
}

function localStack() {
  let out;
  try {
    out = run('supabase', ['status', '-o', 'env'], { shell: process.platform === 'win32' });
  } catch (error) {
    fail(`could not read the local stack (is it running? \`pnpm db:start\`): ${error.message}`);
  }
  const env = {};
  for (const line of out.split('\n')) {
    const match = line.match(/^([A-Z_]+)="?(.*?)"?$/);
    if (match) env[match[1]] = match[2];
  }
  const apiUrl = env.API_URL;
  const serviceKey = env.SECRET_KEY || env.SERVICE_ROLE_KEY;
  if (!apiUrl || !serviceKey) fail('`supabase status -o env` printed no API_URL / service key.');
  return { apiUrl, serviceKey };
}

const fileEnv = readEnvFile(webEnvFile);
const env = { ...fileEnv, ...process.env };
const adminEnv = { ...readEnvFile(adminEnvFile), ...process.env };
const secret = env.REVALIDATE_SECRET;
if (!secret || secret.length < 32) {
  fail(
    `REVALIDATE_SECRET (at least 32 characters) is missing; set it in ${path.relative(repoRoot, webEnvFile)}.`
  );
}
const siteUrl = env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3101';
const revalidateUrl = targetUrl(siteUrl, env.REVALIDATE_TARGET_URL);

const { apiUrl, serviceKey } = localStack();
const supabase = createClient(apiUrl, serviceKey, { auth: { persistSession: false } });

// The web app's lead form sends LEAD_SUBMIT_SECRET; submit_lead() compares it with the Vault copy.
const leadSecret = env.LEAD_SUBMIT_SECRET;
if (!leadSecret || leadSecret.length < 32) {
  fail(
    `LEAD_SUBMIT_SECRET (at least 32 characters) is missing; set it in ${path.relative(repoRoot, webEnvFile)}.`
  );
}

const secrets = [
  ['revalidate_url', revalidateUrl],
  ['revalidate_secret', secret],
  ['lead_submit_secret', leadSecret],
  ['site_url', siteUrl.replace(/\/+$/, '')],
  ['site_env', env.NEXT_PUBLIC_SITE_ENV === 'production' ? 'production' : 'development']
];

// The database tells the admin about each new lead (POST /api/hooks/lead, x-lead-secret).
const notifySecret = adminEnv.LEAD_NOTIFY_SECRET;
if (notifySecret) {
  if (notifySecret.length < 32) fail('LEAD_NOTIFY_SECRET must be at least 32 characters.');
  const adminUrl = adminEnv.ADMIN_URL || 'http://localhost:3100';
  secrets.push([
    'lead_notify_url',
    targetUrl(adminUrl, adminEnv.LEAD_NOTIFY_TARGET_URL, '/api/hooks/lead')
  ]);
  secrets.push(['lead_notify_secret', notifySecret]);
} else {
  console.warn(
    `db:secrets: LEAD_NOTIFY_SECRET is not set in ${path.relative(repoRoot, adminEnvFile)}; new-lead emails stay off.`
  );
}

for (const [name, value] of secrets) {
  const { error } = await supabase.rpc('upsert_vault_secret', { p_name: name, p_value: value });
  if (error) fail(`could not store ${name}: ${error.message}`);
}

process.stdout.write(
  `db:secrets: stored ${secrets.map(([name]) => name).join(', ')} (revalidate_url = ${revalidateUrl}).\n`
);
