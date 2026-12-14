import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

test('a Storybook cache hit preserves the latest unit coverage', (t) => {
	const cwd = mkdtempSync(join(tmpdir(), 'storybook-cache-'));
	t.after(() => rmSync(cwd, { recursive: true, force: true }));
	copyFileSync(new URL('../turbo.json', import.meta.url), join(cwd, 'turbo.json'));
	writeFileSync(join(cwd, 'package.json'), JSON.stringify({ private: true, packageManager: 'npm@10.9.2', workspaces: ['ui'] }));
	writeFileSync(join(cwd, '.gitignore'), 'coverage/\n.turbo/\n');
	mkdirSync(join(cwd, 'ui/coverage'), { recursive: true });
	writeFileSync(join(cwd, 'ui/package.json'), JSON.stringify({ name: 'ui', scripts: { 'test-storybook': 'node --version' } }));

	const turbo = fileURLToPath(import.meta.resolve('turbo'));
	const run = () => execFileSync(process.execPath, [turbo, 'run', 'test-storybook', '--cache=local:rw'], { cwd, encoding: 'utf8', stdio: 'pipe' });
	const report = join(cwd, 'ui/coverage/lcov.info');
	writeFileSync(report, 'old unit report');
	run();
	writeFileSync(report, 'current unit report');
	assert.match(run(), /cache hit/);
	assert.equal(readFileSync(report, 'utf8'), 'current unit report');
});
