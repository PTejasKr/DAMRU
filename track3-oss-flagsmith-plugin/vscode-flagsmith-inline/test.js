const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { extractFlagReferences, fetchLiveFlags, formatInlineAnnotation } = require('./extension');

test('extractFlagReferences detects Flagsmith SDK calls with line numbers', () => {
  const sample = [
    "const show = flagsmith.hasFeature('signup_form_variant');",
    'const copy = flagsmith.getValue("hero_headline");',
    'const nothing = otherCall("ignored");',
  ].join('\n');

  const refs = extractFlagReferences(sample);
  assert.equal(refs.length, 2);
  assert.deepEqual(refs[0], { flagName: 'signup_form_variant', line: 0, character: 23 });
  assert.deepEqual(refs[1], { flagName: 'hero_headline', line: 1, character: 23 });
});

test('fetchLiveFlags queries Flagsmith API and formats inline annotations', async () => {
  const server = http.createServer((req, res) => {
    if (req.url === '/api/v1/flags/' && req.headers['x-environment-key'] === 'dev_key') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify([
        { feature: { name: 'signup_form_variant' }, enabled: true, feature_state_value: 'variant_3_field' },
        { feature: { name: 'hero_headline' }, enabled: false, feature_state_value: null },
      ]));
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();

  try {
    const flags = await fetchLiveFlags(`http://127.0.0.1:${port}/api/v1`, 'dev_key');
    assert.equal(formatInlineAnnotation(flags.get('signup_form_variant')), 'Flagsmith: ON = "variant_3_field"');
    assert.equal(formatInlineAnnotation(flags.get('hero_headline')), 'Flagsmith: OFF');
    assert.equal(formatInlineAnnotation(flags.get('missing_flag')), 'Flagsmith: [unknown flag]');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
