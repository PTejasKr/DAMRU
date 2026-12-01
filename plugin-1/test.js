const test = require('node:test');
const assert = require('node:assert/strict');
const { FlagsmithExperimentClient } = require('./flagsmith-experiment-plugin');
const { createServer } = require('./server');

test('FlagsmithExperimentClient buckets deterministically and tracks conversions', async () => {
  const client = new FlagsmithExperimentClient({ environmentKey: '' });
  const eval1 = await client.evaluate('alice_123');
  const eval2 = await client.evaluate('alice_123');
  assert.equal(eval1.variant, eval2.variant);
  assert.equal(eval1.flagName, 'signup_form_variant');

  const tracked = client.trackConversion('alice_123', 'signup_completed');
  assert.equal(tracked.tracked, true);
  assert.equal(tracked.variant, eval1.variant);

  const results = client.getResults(1000);
  assert.equal(results.variants[eval1.variant].impressions, 1);
  assert.equal(results.variants[eval1.variant].conversions, 1);
});

test('HTTP server health, evaluate, track, simulate, and results endpoints work', async () => {
  const server = createServer(new FlagsmithExperimentClient({ environmentKey: '' }));
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.status, 'running');
    assert.equal(health.plugin, 'damru');

    const evalRes = await fetch(`${baseUrl}/api/evaluate?userId=test_user_1`);
    assert.equal(evalRes.status, 200);
    const evalData = await evalRes.json();
    assert.ok(['control_6_field', 'variant_3_field'].includes(evalData.variant));

    const trackRes = await fetch(`${baseUrl}/api/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: 'test_user_1', eventName: 'signup_completed' }),
    });
    assert.equal(trackRes.status, 200);

    const simRes = await fetch(`${baseUrl}/api/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ count: 100 }),
    });
    assert.equal(simRes.status, 200);
    const simData = await simRes.json();
    assert.equal(simData.simulatedUsers, 100);
    assert.ok(simData.results.variants.control_6_field.impressions > 0);
    assert.ok(simData.results.variants.variant_3_field.impressions > 0);

    const statusRes = await fetch(`${baseUrl}/api/doctor/status`);
    assert.equal(statusRes.status, 200);
    const statusData = await statusRes.json();
    assert.equal(statusData.schema, 1);
    assert.equal(statusData.overall, 'ready');

    const verifyRes = await fetch(`${baseUrl}/api/doctor/verify`, { method: 'POST' });
    assert.equal(verifyRes.status, 200);
    const verifyData = await verifyRes.json();
    assert.equal(verifyData.overall, 'ready');
    assert.ok(verifyData.flagName.startsWith('doctor-tmp-'));
    assert.equal(verifyData.verification.cleanup_confirmed, true);

    const faviconRes = await fetch(`${baseUrl}/favicon.png`);
    assert.equal(faviconRes.status, 200);
    assert.equal(faviconRes.headers.get('content-type'), 'image/png');

    const studioRes = await fetch(`${baseUrl}/assets/hero/hero-studio.jpg`);
    assert.equal(studioRes.status, 200);
    assert.equal(studioRes.headers.get('content-type'), 'image/jpeg');

    for (const docPath of ['/workflow', '/experiment', '/modules', '/security']) {
      const docRes = await fetch(`${baseUrl}${docPath}`);
      assert.equal(docRes.status, 200);
    }

    const iconRes = await fetch(`${baseUrl}/assets/hero/icon.png`);
    assert.equal(iconRes.status, 200);
    assert.equal(iconRes.headers.get('content-type'), 'image/png');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
