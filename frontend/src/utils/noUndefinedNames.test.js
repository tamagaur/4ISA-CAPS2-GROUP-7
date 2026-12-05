// No source file may use a name it never declared or imported. The build does not catch it: the page crashes when the line
// runs ("Something went wrong"). That is how Dashboard > Del Monte > Forecast broke (ReferenceError: nextForecast, found
// 2026-12-05). This runs oxlint's no-undef alone over src/. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));

test('every name used in src/ is declared or imported', () => {
  const dir = mkdtempSync(join(tmpdir(), 'oxlint-undef-'));
  try {
    const config = join(dir, 'oxlintrc.json');
    writeFileSync(config, JSON.stringify({ env: { browser: true, es2024: true, node: true }, rules: {} }));
    const run = spawnSync(process.execPath,
      [join(root, 'node_modules', 'oxlint', 'bin', 'oxlint'), '-c', config, '-A', 'all', '-D', 'no-undef', 'src'],
      { cwd: root, encoding: 'utf8' });
    assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
