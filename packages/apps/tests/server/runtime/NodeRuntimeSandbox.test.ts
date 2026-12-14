import * as assert from 'node:assert';
import { describe, it } from 'node:test';

import { isBlockedBuiltinModule, sandboxRequire } from '../../../node-runtime/src/lib/require';

describe('Node runtime sandboxRequire', () => {
	it('allows safe built-in modules with or without node: prefix', () => {
		for (const mod of ['path', 'node:path', 'url', 'crypto', 'node:crypto', 'buffer', 'stream', 'zlib', 'util', 'querystring']) {
			assert.ok(sandboxRequire(mod), `expected ${mod} to be allowed`);
		}
	});

	it('blocks fs, net, http, https, os, and process/vm/worker modules', () => {
		for (const mod of [
			'fs',
			'node:fs',
			'node:fs/promises',
			'net',
			'node:net',
			'http',
			'node:http',
			'https',
			'node:https',
			'os',
			'node:os',
			'child_process',
			'node:child_process',
			'worker_threads',
			'node:worker_threads',
			'vm',
			'node:vm',
			'process',
			'node:process',
			'path-evil',
			'url/../../fs',
			'@rocket.chat/apps-engine/../node-runtime/src/main',
		]) {
			assert.throws(() => sandboxRequire(mod), /is not allowed/, `expected ${mod} to throw`);
		}
	});

	it('identifies blocked built-in modules consistently', () => {
		assert.strictEqual(isBlockedBuiltinModule('fs'), true);
		assert.strictEqual(isBlockedBuiltinModule('node:fs/promises'), true);
		assert.strictEqual(isBlockedBuiltinModule('net'), true);
		assert.strictEqual(isBlockedBuiltinModule('http'), true);
		assert.strictEqual(isBlockedBuiltinModule('https'), true);
		assert.strictEqual(isBlockedBuiltinModule('os'), true);
		assert.strictEqual(isBlockedBuiltinModule('node:sqlite'), true);
		assert.strictEqual(isBlockedBuiltinModule('crypto'), false);
		assert.strictEqual(isBlockedBuiltinModule('node:path/posix'), false);
	});
});
