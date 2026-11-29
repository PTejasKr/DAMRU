/**
 * Damru — Flagsmith Inline Flag Inspector (VS Code Extension)
 *
 * Scans source files for Flagsmith SDK calls (hasFeature, getValue, getFlag)
 * and resolves live flag values from a self-hosted Flagsmith API.
 */

const FLAG_CALL_REGEX = /\b(?:hasFeature|getValue|getFlag)\(\s*['"`]([a-zA-Z0-9_.-]+)['"`]\s*\)/g;

function extractFlagReferences(sourceText) {
  const refs = [];
  const lines = sourceText.split(/\r?\n/);
  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const line = lines[lineIdx];
    FLAG_CALL_REGEX.lastIndex = 0;
    let match;
    while ((match = FLAG_CALL_REGEX.exec(line)) !== null) {
      refs.push({
        flagName: match[1],
        line: lineIdx,
        character: match.index,
      });
    }
  }
  return refs;
}

async function fetchLiveFlags(apiUrl, environmentKey) {
  if (!/^https?:\/\//i.test(apiUrl)) {
    throw new Error('apiUrl must use http:// or https://');
  }
  const url = `${apiUrl.replace(/\/+$/, '')}/flags/`;
  const res = await fetch(url, {
    headers: { 'X-Environment-Key': environmentKey },
    signal: AbortSignal.timeout(3000),
  });
  if (!res.ok) {
    throw new Error(`Flagsmith API returned ${res.status}`);
  }
  const items = await res.json();
  const map = new Map();
  for (const item of items) {
    const name = item.feature?.name;
    if (name) {
      map.set(name, {
        enabled: Boolean(item.enabled),
        value: item.feature_state_value ?? null,
      });
    }
  }
  return map;
}

function formatInlineAnnotation(flagState) {
  if (!flagState) return 'Flagsmith: [unknown flag]';
  const status = flagState.enabled ? 'ON' : 'OFF';
  const val = flagState.value !== null && flagState.value !== '' ? ` = ${JSON.stringify(flagState.value)}` : '';
  return `Flagsmith: ${status}${val}`;
}

function activate(context) {
  // Lazy-require vscode so pure logic & API helpers remain testable in Node.js
  const vscode = require('vscode');
  let cachedFlags = new Map();

  const refresh = async () => {
    const cfg = vscode.workspace.getConfiguration('flagsmith');
    const apiUrl = cfg.get('apiUrl') || 'http://localhost:8000/api/v1';
    const envKey = cfg.get('environmentKey') || '';
    if (!envKey) return;
    try {
      cachedFlags = await fetchLiveFlags(apiUrl, envKey);
    } catch {
      // Keep previous cache on transient network errors
    }
  };

  const codeLensProvider = {
    provideCodeLenses(document) {
      const refs = extractFlagReferences(document.getText());
      return refs.map((ref) => {
        const range = new vscode.Range(ref.line, ref.character, ref.line, ref.character);
        return new vscode.CodeLens(range, {
          title: formatInlineAnnotation(cachedFlags.get(ref.flagName)),
          command: 'flagsmith.refreshFlags',
        });
      });
    },
  };

  context.subscriptions.push(
    vscode.commands.registerCommand('flagsmith.refreshFlags', refresh),
    vscode.languages.registerCodeLensProvider({ scheme: 'file' }, codeLensProvider)
  );
  refresh();
}

module.exports = {
  extractFlagReferences,
  fetchLiveFlags,
  formatInlineAnnotation,
  activate,
};
