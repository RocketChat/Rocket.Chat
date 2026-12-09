import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { it } from 'node:test';
import { runInNewContext } from 'node:vm';

it('ships the compiled encryption service worker at /enc.js without requiring a client build', (t) => {
	const dir = mkdtempSync(join(tmpdir(), 'encryption-worker-'));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	const tsc = join(dirname(require.resolve('typescript/package.json')), 'bin/tsc');
	execFileSync(process.execPath, [tsc, '-p', join(__dirname, 'workers'), '--outDir', dir]);

	const published = readFileSync(join(__dirname, '../public/enc.js'), 'utf8');
	assert.equal(published, readFileSync(join(dir, 'enc.js'), 'utf8'), 'Run yarn build:encryption-worker to update public/enc.js');
	const ready = Promise.resolve();
	const worker = Object.assign(new EventTarget(), { skipWaiting: () => ready });
	runInNewContext(published, { self: worker });
	let waiting: unknown;
	worker.dispatchEvent(
		Object.assign(new Event('install'), {
			waitUntil: (promise: Promise<void>) => {
				waiting = promise;
			},
		}),
	);
	assert.equal(waiting, ready);
});
