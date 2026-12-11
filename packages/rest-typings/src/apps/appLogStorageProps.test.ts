import assert from 'node:assert';
import { describe, it } from 'node:test';

import { isAppLogStoragePolicyProps } from './appLogStorageProps';

describe('isAppLogStoragePolicyProps', () => {
	it('accepts each policy an admin can choose', () => {
		assert.equal(isAppLogStoragePolicyProps({ policy: 'all' }), true);
		assert.equal(isAppLogStoragePolicyProps({ policy: 'errors' }), true);
		assert.equal(isAppLogStoragePolicyProps({ policy: 'none' }), true);
	});

	it('rejects null', () => {
		assert.equal(isAppLogStoragePolicyProps({ policy: null }), false);
	});

	it('rejects an unknown policy', () => {
		assert.equal(isAppLogStoragePolicyProps({ policy: 'some' }), false);
	});

	it('rejects a body without a policy', () => {
		assert.equal(isAppLogStoragePolicyProps({}), false);
	});

	it('rejects extra properties', () => {
		assert.equal(isAppLogStoragePolicyProps({ policy: 'all', appId: 'app' }), false);
	});
});
