import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parse } from 'yaml';

test('E2E cleanup skips pruning and shows diagnostics when a pull fails', (t) => {
	const { steps } = parse(readFileSync(new URL('../.github/workflows/ci-test-e2e.yml', import.meta.url), 'utf8')).jobs.test;
	const temp = mkdtempSync(join(tmpdir(), 'e2e-prefetch-'));
	t.after(() => rmSync(temp, { recursive: true, force: true }));
	const pull = steps.find((step) => step.name?.startsWith('Prefetch test images')).run;
	const cleanup = steps.find((step) => step.name === 'Remove unused Docker images').run;
	const run = (script, status) =>
		execFileSync('bash', ['-ec', `docker() { echo "$@"; return ${status}; }\n${script}\nwait`], {
			encoding: 'utf8',
			env: { RUNNER_TEMP: temp, RELEASE: 'ce' },
		});

	assert.match(run(cleanup, 0), /system prune/);
	run(pull, 1);
	const pending = run(cleanup, 0);
	assert.doesNotMatch(pending, /system prune/);
	assert.match(pending, /::warning::/);
	assert.match(pending, /compose pull: .*rocketchat/);
	run(pull, 0);
	assert.match(run(cleanup, 0), /system prune/);
});
