import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { packages } from '../publish-missing.mjs';

// pnpm normalizes file modes on pack, even if the build artifact was executable.
// Inspect what a consumer extracts, after building the platform packages.
for (const name of packages.filter(pkg => /^jsc-(linux|darwin)-/.test(pkg))) {
  test(`${name} ships an executable compiler`, { skip: process.platform === 'win32' }, t => {
    const cwd = fileURLToPath(new URL(`../../packages/${name}/`, import.meta.url));
    const dir = mkdtempSync(join(tmpdir(), 'jsc-package-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    execFileSync('pnpm', ['pack', '--pack-destination', dir], { cwd });
    const [archive] = readdirSync(dir).filter(file => file.endsWith('.tgz'));
    execFileSync('tar', ['-xzf', join(dir, archive), '-C', dir, 'package/bin/jsc']);
    const binary = statSync(join(dir, 'package/bin/jsc'));
    assert.ok(binary.isFile() && binary.size > 0);
    assert.ok(binary.mode & 0o100, 'package/bin/jsc must be executable after installation');
  });
}
