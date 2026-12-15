import * as assert from 'node:assert';
import * as path from 'node:path';
import { describe, it } from 'node:test';

// The subprocess runs this module, so the check must hold for the module and what it loads.
import '../host';

describe('host client module', () => {
	it('loads the client without any Zod module', () => {
		const loaded = Object.keys(require.cache);

		assert.ok(
			loaded.some((file) => file.includes(`${path.sep}rpc${path.sep}client.`)),
			'the rpc/client module is not in the cache',
		);
		assert.deepStrictEqual(
			loaded.filter((file) => file.includes(`${path.sep}zod${path.sep}`)),
			[],
		);
	});
});
