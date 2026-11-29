#!/usr/bin/env node
import { redactSecrets, verifyFlagsmithEndToEnd } from './index';

async function main(): Promise<void> {
  const apiUrl = process.env.FLAGSMITH_API_URL || 'http://localhost:8000/api/v1';
  const apiToken = process.env.FLAGSMITH_API_TOKEN || '';
  const environmentKey = process.env.FLAGSMITH_ENV_KEY || '';
  const projectId = process.env.FLAGSMITH_PROJECT_ID ? Number(process.env.FLAGSMITH_PROJECT_ID) : undefined;
  const allowRemote = process.argv.includes('--allow-remote');

  const result = await verifyFlagsmithEndToEnd({
    apiUrl,
    apiToken,
    environmentKey,
    projectId,
    allowRemote,
  });

  console.log(redactSecrets(JSON.stringify(result, null, 2), [apiToken, environmentKey]));
}

main().catch((err) => {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(
    'flagsmith-doctor verify failed:',
    redactSecrets(msg, [process.env.FLAGSMITH_API_TOKEN || '', process.env.FLAGSMITH_ENV_KEY || ''])
  );
  process.exit(2);
});
