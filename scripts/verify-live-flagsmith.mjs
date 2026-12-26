#!/usr/bin/env node
/**
 * Live Self-Hosted Flagsmith E2E Verification Suite
 *
 * Proves all three Damru components against a real Flagsmith instance
 * (e.g. started via `docker compose -f plugin-3/docker-compose.yml up -d`):
 *   1. damru/ts-verify (end-to-end create -> evaluate -> delete -> 404 check)
 *   2. plugin-3/flagsmith_cli_plugin.py (real API feature list & toggle)
 *   3. plugin-1/server.js (health mode=flagsmith-api, /api/extract, /api/evaluate, /api/doctor/verify)
 */

import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BASE_URL = (process.env.FLAGSMITH_BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
const API_URL = `${BASE_URL}/api/v1`;

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForFlagsmith(timeoutMs = 120000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE_URL}/health`, { signal: AbortSignal.timeout(3000) });
      if (res.ok) return;
    } catch {
      // Retry until ready
    }
    await sleep(2000);
  }
  throw new Error(`Flagsmith at ${BASE_URL}/health did not become ready within ${timeoutMs / 1000}s`);
}

async function apiJson(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    signal: AbortSignal.timeout(10000),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} ${url}: ${typeof data === 'string' ? data : JSON.stringify(data)}`);
  }
  return data;
}

async function bootstrapFlagsmith() {
  const suffix = Date.now();
  const email = process.env.FLAGSMITH_ADMIN_EMAIL || `damru-${suffix}@example.com`;
  const password = process.env.FLAGSMITH_ADMIN_PASSWORD || `DamruPass!${suffix}`;

  const reg = await apiJson(`${API_URL}/auth/users/`, {
    method: 'POST',
    body: JSON.stringify({
      email,
      password,
      re_password: password,
      first_name: 'Damru',
      last_name: 'Verifier',
    }),
  });

  let token = reg.key || reg.auth_token;
  if (!token) {
    const login = await apiJson(`${API_URL}/auth/login/`, {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    token = login.key;
  }
  assert.ok(token, 'Expected auth token from Flagsmith registration/login');
  const authHeader = { Authorization: `Token ${token}` };

  const org = await apiJson(`${API_URL}/organisations/`, {
    method: 'POST',
    headers: authHeader,
    body: JSON.stringify({ name: `Damru Org ${suffix}` }),
  });

  const project = await apiJson(`${API_URL}/projects/`, {
    method: 'POST',
    headers: authHeader,
    body: JSON.stringify({ name: `Damru Project ${suffix}`, organisation: org.id }),
  });

  const envs = await apiJson(`${API_URL}/environments/?project=${project.id}`, {
    headers: authHeader,
  });
  const envList = Array.isArray(envs) ? envs : (envs.results || []);
  assert.ok(envList.length > 0, 'Expected at least one Flagsmith environment');

  const envKey = envList[0].api_key;
  assert.ok(envKey, 'Expected environment api_key');

  // Seed signup_form_variant for plugin-1 experiment test
  await apiJson(`${API_URL}/projects/${project.id}/features/`, {
    method: 'POST',
    headers: authHeader,
    body: JSON.stringify({
      name: 'signup_form_variant',
      type: 'STANDARD',
      initial_value: 'variant_3_field',
      default_enabled: true,
    }),
  });

  return { token, projectId: project.id, envKey };
}

async function run() {
  console.log(`[1/4] Waiting for self-hosted Flagsmith at ${BASE_URL}...`);
  await waitForFlagsmith();

  console.log('[2/4] Bootstrapping org, project, environment key, and seed flag...');
  let bootstrapped = null;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      bootstrapped = await bootstrapFlagsmith();
      break;
    } catch (err) {
      if (attempt === 5) throw err;
      console.log(`      Bootstrap attempt ${attempt} failed (${err.message}); retrying in 3s...`);
      await sleep(3000);
    }
  }
  const { token, projectId, envKey } = bootstrapped;
  console.log(`      Bootstrapped project=${projectId}`);

  console.log('[3/4] Running damru/ts-verify F6 end-to-end check against real Flagsmith...');
  const tsVerifyCli = path.join(ROOT, 'damru', 'ts-verify', 'dist', 'cli.js');
  const tsOut = execFileSync(process.execPath, [tsVerifyCli], {
    env: {
      ...process.env,
      FLAGSMITH_API_URL: API_URL,
      FLAGSMITH_API_TOKEN: token,
      FLAGSMITH_ENV_KEY: envKey,
      FLAGSMITH_PROJECT_ID: String(projectId),
    },
    encoding: 'utf8',
  });
  console.log(`      ts-verify output: ${tsOut.trim()}`);

  console.log('[3b/4] Verifying plugin-3 Python CLI toggle against real Flagsmith...');
  const pyBin = process.platform === 'win32' ? 'python' : 'python3';
  const pyScript = path.join(ROOT, 'plugin-3', 'flagsmith_cli_plugin.py');
  const pyList = execFileSync(pyBin, [
    pyScript,
    '--url', BASE_URL,
    '--env', envKey,
    '--admin-token', token,
    '--toggle', 'signup_form_variant',
    '--json',
  ], { encoding: 'utf8' });
  const parsedFlags = JSON.parse(pyList);
  const toggled = parsedFlags.find((f) => (f.feature?.name || f.name) === 'signup_form_variant');
  assert.ok(toggled, 'plugin-3 list should include signup_form_variant from real Flagsmith');
  assert.equal(toggled.enabled, false, 'signup_form_variant should be toggled from true to false');

  // Toggle back to true so plugin-1 evaluates the enabled flag from Flagsmith API
  const pyListBack = execFileSync(pyBin, [
    pyScript,
    '--url', BASE_URL,
    '--env', envKey,
    '--admin-token', token,
    '--toggle', 'signup_form_variant',
    '--json',
  ], { encoding: 'utf8' });
  const parsedBack = JSON.parse(pyListBack);
  const restored = parsedBack.find((f) => (f.feature?.name || f.name) === 'signup_form_variant');
  assert.equal(restored.enabled, true, 'signup_form_variant should be toggled back to true');

  console.log('[4/4] Verifying plugin-1 experiment server against real Flagsmith...');
  const port = 3099;
  const serverProc = spawn(process.execPath, [path.join(ROOT, 'plugin-1', 'server.js')], {
    env: {
      ...process.env,
      PORT: String(port),
      FLAGSMITH_API_URL: API_URL,
      FLAGSMITH_ENV_KEY: envKey,
      FLAGSMITH_API_TOKEN: token,
      FLAGSMITH_PROJECT_ID: String(projectId),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    let healthy = false;
    for (let i = 0; i < 20; i++) {
      try {
        const h = await apiJson(`http://127.0.0.1:${port}/health`);
        if (h.status === 'running') {
          assert.equal(h.mode, 'flagsmith-api');
          healthy = true;
          break;
        }
      } catch {
        await sleep(250);
      }
    }
    assert.ok(healthy, 'plugin-1 server did not become healthy');

    const extracted = await apiJson(`http://127.0.0.1:${port}/api/extract`);
    assert.equal(extracted.source, 'flagsmith-api');
    assert.ok(extracted.flags.some((f) => f.name === 'signup_form_variant'));

    const evalRes = await apiJson(`http://127.0.0.1:${port}/api/evaluate?userId=live_e2e_user`);
    assert.equal(evalRes.source, 'flagsmith-api');

    const doctorRes = await apiJson(`http://127.0.0.1:${port}/api/doctor/verify`, {
      method: 'POST',
      body: '{}',
    });
    assert.equal(doctorRes.overall, 'ready');
    assert.equal(doctorRes.mode, 'flagsmith-api');
    assert.equal(doctorRes.verification.cleanup_confirmed, true);
    console.log('ALL LIVE SELF-HOSTED FLAGSMITH E2E CHECKS PASSED!');
  } finally {
    serverProc.kill();
  }
}

run().catch((err) => {
  console.error('LIVE FLAGSMITH E2E FAILED:', err);
  process.exit(1);
});
