const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { verifyFlagsmithEndToEnd, assertLocalBaseUrl, redactSecrets } = require('./dist/index');

function startMockFlagsmith({ failEval = false } = {}) {
  const flags = new Map();
  let nextId = 10;

  const server = http.createServer((req, res) => {
    const url = req.url || '/';
    if (req.method === 'GET' && url === '/api/v1/') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ status: 'ok' }));
    }
    if (req.method === 'POST' && url === '/api/v1/projects/1/features/') {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        const parsed = JSON.parse(body);
        const id = nextId++;
        flags.set(id, { id, name: parsed.name, value: parsed.initial_value, enabled: parsed.default_enabled });
        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ id, name: parsed.name }));
      });
      return;
    }
    if (req.method === 'GET' && url.startsWith('/api/v1/identities/')) {
      if (failEval) {
        res.writeHead(500);
        return res.end(JSON.stringify({ error: 'eval failed' }));
      }
      const list = Array.from(flags.values()).map((f) => ({
        feature: { name: f.name },
        enabled: f.enabled,
        feature_state_value: f.value,
      }));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ flags: list }));
    }
    const delMatch = url.match(/^\/api\/v1\/projects\/1\/features\/(\d+)\/$/);
    if (delMatch) {
      const id = Number(delMatch[1]);
      if (req.method === 'DELETE') {
        flags.delete(id);
        res.writeHead(204);
        return res.end();
      }
      if (req.method === 'GET') {
        res.writeHead(flags.has(id) ? 200 : 404);
        return res.end();
      }
    }
    res.writeHead(404);
    res.end();
  });

  return { server, flags };
}

test('F6: creates, evaluates, and deletes doctor-tmp-* flag', async () => {
  const { server, flags } = startMockFlagsmith();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    const result = await verifyFlagsmithEndToEnd({
      apiUrl: `http://127.0.0.1:${port}/api/v1`,
      apiToken: 'test-token-secret',
      environmentKey: 'test-env-key',
      projectId: 1,
    });
    assert.equal(result.healthy, true);
    assert.ok(result.flagName.startsWith('doctor-tmp-'));
    assert.equal(result.evaluatedValue, 'doctor_ok');
    assert.equal(result.deletedConfirmed, true);
    assert.equal(flags.size, 0);
    assert.ok(!JSON.stringify(result).includes('test-token-secret'));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('SP-01 & SP-02: redacts tokens and refuses non-local URLs without allowRemote', async () => {
  assert.throws(
    () => assertLocalBaseUrl('https://api.flagsmith.com/api/v1', false),
    /SP-02/
  );
  assert.equal(
    assertLocalBaseUrl('https://api.flagsmith.com/api/v1', true),
    'https://api.flagsmith.com/api/v1'
  );
  const redacted = redactSecrets('Bearer super_secret_tok', ['super_secret_tok']);
  assert.equal(redacted, 'Bearer [REDACTED]');
});

test('SP-06: temporary flag is still deleted even when evaluation fails', async () => {
  const { server, flags } = startMockFlagsmith({ failEval: true });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    await assert.rejects(
      () =>
        verifyFlagsmithEndToEnd({
          apiUrl: `http://127.0.0.1:${port}/api/v1`,
          apiToken: 'secret-token-xyz',
          environmentKey: 'env-key-xyz',
          projectId: 1,
        }),
      /Failed to evaluate identities/
    );
    assert.equal(flags.size, 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
