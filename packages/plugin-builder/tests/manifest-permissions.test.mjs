import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';

const cliPath = fileURLToPath(new URL('../dist/cli.js', import.meta.url));

function createPlugin(t, permissions) {
  const cwd = mkdtempSync(join(tmpdir(), 'songloft-permissions-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, 'src'));
  writeFileSync(join(cwd, 'src', 'main.js'), 'globalThis.onInit = () => {};');
  writeFileSync(join(cwd, 'plugin.json'), JSON.stringify({
    name: 'Permission test',
    version: '1.0.0',
    entryPath: 'permission-test',
    main: 'main.js',
    permissions,
  }));
  return cwd;
}

test('build and validate warn about unknown permissions without blocking packaging', async (t) => {
  const permissions = ['events', 'future.read', 'storage'];
  const cwd = createPlugin(t, permissions);

  const build = spawnSync(process.execPath, [cliPath, 'build'], { cwd, encoding: 'utf8' });
  assert.equal(build.status, 0, build.stderr);
  assert.match(build.stderr, /Warning: unknown permission: events/);
  assert.match(build.stderr, /Warning: unknown permission: future\.read/);
  assert.doesNotMatch(build.stderr, /unknown permission: storage/);

  const zip = await JSZip.loadAsync(readFileSync(join(cwd, 'dist', 'permission-test.jsplugin.zip')));
  const manifest = await zip.file('plugin.json').async('string');
  assert.deepEqual(JSON.parse(manifest).permissions, permissions);
  writeFileSync(join(cwd, 'plugin.json'), manifest);

  const validate = spawnSync(process.execPath, [cliPath, 'validate'], { cwd, encoding: 'utf8' });
  assert.equal(validate.status, 0, validate.stderr);
  assert.match(validate.stderr, /Warning: unknown permission: events/);
  assert.match(validate.stderr, /Warning: unknown permission: future\.read/);
});

test('build rejects malformed permission declarations', (t) => {
  for (const [permissions, expectedError] of [
    ['storage', /permissions must be an array/],
    [[null], /permissions must contain only non-empty strings/],
    [[' '], /permissions must contain only non-empty strings/],
  ]) {
    const cwd = createPlugin(t, permissions);
    const build = spawnSync(process.execPath, [cliPath, 'build'], { cwd, encoding: 'utf8' });
    assert.equal(build.status, 1, build.stdout);
    assert.match(build.stderr, expectedError);
  }
});
