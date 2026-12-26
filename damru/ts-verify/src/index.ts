export interface VerifyOptions {
  apiUrl?: string;
  apiToken: string;
  environmentKey: string;
  projectId?: number;
  expectedValue?: string;
  expectedFlags?: string[];
  allowRemote?: boolean;
}

export interface VerifyResult {
  healthy: boolean;
  flagName: string;
  createdId: number;
  evaluatedValue: string;
  deletedConfirmed: boolean;
  liveFlagsCount: number;
  missingExpectedFlags: string[];
  durationMs: number;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/** SP-01: Redact sensitive tokens from any error or log string. */
export function redactSecrets(text: string, secrets: string[]): string {
  let out = text;
  for (const secret of secrets) {
    if (secret && secret.trim().length > 0) {
      out = out.split(secret).join('[REDACTED]');
    }
  }
  return out;
}

/** SP-02: Refuse any non-local Flagsmith base URL unless allowRemote is true. */
export function assertLocalBaseUrl(rawUrl: string, allowRemote = false): string {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('apiUrl must use http:// or https://');
  }
  if (!allowRemote && !LOCAL_HOSTS.has(parsed.hostname)) {
    throw new Error(
      `Refusing non-local URL '${parsed.origin}' without --allow-remote (SP-02)`
    );
  }
  return rawUrl.replace(/\/+$/, '');
}

async function apiJson<T>(
  url: string,
  init: RequestInit & { headers?: Record<string, string> }
): Promise<{ status: number; data: T }> {
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(5000),
  });
  const text = await res.text();
  const data = (text ? JSON.parse(text) : {}) as T;
  return { status: res.status, data };
}

/**
 * F6 End-to-End Verification with SP-01, SP-02, and SP-06 guarantees.
 */
export async function verifyFlagsmithEndToEnd(options: VerifyOptions): Promise<VerifyResult> {
  const start = Date.now();
  const rawUrl = options.apiUrl || 'http://localhost:8000/api/v1';
  const baseUrl = assertLocalBaseUrl(rawUrl, Boolean(options.allowRemote));
  const expectedValue = options.expectedValue ?? 'doctor_ok';
  const flagName = `doctor-tmp-${Date.now()}`;
  const secrets = [options.apiToken, options.environmentKey];

  if (!options.apiToken || !options.environmentKey) {
    throw new Error('FLAGSMITH_API_TOKEN and FLAGSMITH_ENV_KEY must be provided via environment variables');
  }

  let createdId: number | null = null;
  let evaluatedValue = '';
  let deletedConfirmed = false;

  try {
    const origin = new URL(baseUrl).origin;
    let healthy = false;
    for (const healthUrl of [`${origin}/health`, `${baseUrl}/`]) {
      try {
        const check = await fetch(healthUrl, { signal: AbortSignal.timeout(5000) });
        if (check.ok) {
          healthy = true;
          break;
        }
      } catch {
        // Try next health endpoint
      }
    }
    if (!healthy) {
      throw new Error(`Flagsmith API health check failed at ${origin}/health and ${baseUrl}/`);
    }

    const adminHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Token ${options.apiToken}`,
    };

    let projectId = options.projectId;
    if (!projectId) {
      try {
        const projRes = await apiJson<Array<{ id: number }> | { results: Array<{ id: number }> }>(
          `${baseUrl}/projects/`,
          { headers: adminHeaders }
        );
        const list = Array.isArray(projRes.data) ? projRes.data : (projRes.data?.results || []);
        if (list.length > 0 && typeof list[0]?.id === 'number') {
          projectId = list[0].id;
        } else {
          projectId = 1;
        }
      } catch {
        projectId = 1;
      }
    }

    try {
      const createRes = await apiJson<{ id: number; name: string }>(
        `${baseUrl}/projects/${projectId}/features/`,
        {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            name: flagName,
            type: 'STANDARD',
            initial_value: expectedValue,
            default_enabled: true,
          }),
        }
      );
      if (createRes.status !== 201 && createRes.status !== 200) {
        throw new Error(`Failed to create temporary flag (HTTP ${createRes.status})`);
      }
      createdId = createRes.data.id;

      const evalRes = await apiJson<{
        flags?: Array<{ feature?: { name?: string }; enabled?: boolean; feature_state_value?: unknown }>;
      }>(`${baseUrl}/identities/?identifier=doctor_verify_user`, {
        method: 'GET',
        headers: { 'X-Environment-Key': options.environmentKey },
      });

      if (evalRes.status !== 200) {
        throw new Error(`Failed to evaluate identities (HTTP ${evalRes.status})`);
      }

      const found = (evalRes.data.flags || []).find((f) => f.feature?.name === flagName);
      if (!found || !found.enabled || String(found.feature_state_value) !== expectedValue) {
        throw new Error(
          `Flag evaluation mismatch for ${flagName}: got ${JSON.stringify(found ?? null)}`
        );
      }
      evaluatedValue = String(found.feature_state_value);
    } finally {
      if (createdId !== null) {
        const delRes = await fetch(`${baseUrl}/projects/${projectId}/features/${createdId}/`, {
          method: 'DELETE',
          headers: adminHeaders,
          signal: AbortSignal.timeout(5000),
        });
        if (delRes.ok || delRes.status === 204) {
          const confirmRes = await fetch(`${baseUrl}/projects/${projectId}/features/${createdId}/`, {
            method: 'GET',
            headers: adminHeaders,
            signal: AbortSignal.timeout(5000),
          });
          deletedConfirmed = confirmRes.status === 404;
        }
      }
    }

    if (!deletedConfirmed) {
      throw new Error(`Temporary flag ${flagName} (id ${createdId}) deletion could not be confirmed`);
    }

    // Read local Flagsmith environment configuration and compare against expected repo flags
    const flagsRes = await apiJson<Array<{ feature?: { name?: string } }>>(
      `${baseUrl}/flags/`,
      {
        method: 'GET',
        headers: { 'X-Environment-Key': options.environmentKey },
      }
    );
    const liveNames = new Set(
      (Array.isArray(flagsRes.data) ? flagsRes.data : [])
        .map((f) => f.feature?.name)
        .filter((n): n is string => Boolean(n))
    );
    const missingExpectedFlags = (options.expectedFlags || []).filter((f) => !liveNames.has(f));

    return {
      healthy: true,
      flagName,
      createdId: createdId!,
      evaluatedValue,
      deletedConfirmed,
      liveFlagsCount: liveNames.size,
      missingExpectedFlags,
      durationMs: Date.now() - start,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(redactSecrets(msg, secrets));
  }
}
