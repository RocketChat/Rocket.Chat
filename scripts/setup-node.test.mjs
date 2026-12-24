import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempDisposableSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { parseEnv } from 'node:util';

import { parse } from 'yaml';

const require = createRequire(import.meta.url);

test('CI can build deasync while another native install is rewriting cached uv.h', () => {
	using temp = mkdtempDisposableSync(join(tmpdir(), 'setup-node-'));
	const cwd = temp.path;
	const cache = join(cwd, process.versions.node);
	cpSync(resolve(process.execPath, '../../include/node'), join(cache, 'include/node'), { recursive: true });
	writeFileSync(join(cache, 'installVersion'), String(require('node-gyp/package.json').installVersion));
	writeFileSync(join(cache, 'include/node/uv.h'), '');

	const addon = dirname(require.resolve('@kaciras/deasync', { paths: [resolve(import.meta.dirname, '../apps/meteor')] }));
	cpSync(join(addon, 'src'), join(cwd, 'src'), { recursive: true });
	cpSync(join(addon, 'binding.gyp'), join(cwd, 'binding.gyp'));

	const action = parse(readFileSync(new URL('../.github/actions/setup-node/action.yml', import.meta.url), 'utf8'));
	const githubEnv = join(cwd, 'github-env');
	writeFileSync(join(cwd, 'package.json'), '{}');
	writeFileSync(githubEnv, '');
	execFileSync('bash', ['-ec', action.runs.steps.find((step) => step.name === 'yarn config').run], {
		cwd,
		env: { ...process.env, GITHUB_ENV: githubEnv },
	});
	const nodeGyp = require.resolve('node-gyp/bin/node-gyp.js');
	execFileSync(process.execPath, [nodeGyp, 'rebuild', '--ensure', `--devdir=${cwd}`, '--silent'], {
		cwd,
		env: { ...process.env, npm_config_nodedir: undefined, ...parseEnv(readFileSync(githubEnv, 'utf8')) },
	});
});
