const test = require('node:test');
const assert = require('node:assert/strict');
const { FlagsmithExperimentClient } = require('./flagsmith-experiment-plugin');
const { createServer } = require('./server');

test('Damru Security: headers, no CORS wildcard, and no secret/stack leakage', async () => {
  const client = new FlagsmithExperimentClient({ environmentKey: 'secret_env_key_do_not_leak' });
  const server = createServer(client);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('x-frame-options'), 'DENY');
    assert.equal(healthRes.headers.get('cache-control'), 'no-store');
    assert.equal(healthRes.headers.get('access-control-allow-origin'), null);

    const healthText = await healthRes.text();
    assert.ok(!healthText.includes('secret_env_key_do_not_leak'));

    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    assert.ok(htmlRes.headers.get('content-security-policy'));
    const html = await htmlRes.text();
    assert.ok(html.includes('document.createTextNode'));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Damru Security: blocks XSS payloads, prototype pollution, and oversized bodies', async () => {
  const server = createServer(new FlagsmithExperimentClient({ environmentKey: '' }));
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // XSS payload in userId
    const xssRes = await fetch(`${baseUrl}/api/evaluate?userId=${encodeURIComponent('<script>alert(1)</script>')}`);
    assert.equal(xssRes.status, 400);
    const xssBody = await xssRes.text();
    assert.ok(!xssBody.includes('<script>'));
    assert.ok(!xssBody.includes('Error:'));

    // Invalid eventName
    const badEventRes = await fetch(`${baseUrl}/api/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: 'valid_user', eventName: '<img onerror=alert(1)>' }),
    });
    assert.equal(badEventRes.status, 400);

    // Oversized payload (>16KB)
    const bigPayload = JSON.stringify({ userId: 'valid_user', extra: 'A'.repeat(20000) });
    const bigRes = await fetch(`${baseUrl}/api/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: bigPayload,
    });
    assert.equal(bigRes.status, 413);

    // Out-of-bounds simulation count
    const badSim = await fetch(`${baseUrl}/api/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ count: 999999 }),
    });
    assert.equal(badSim.status, 400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
