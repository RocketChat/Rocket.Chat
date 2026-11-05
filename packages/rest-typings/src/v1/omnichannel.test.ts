import assert from 'node:assert';
import { describe, it } from 'node:test';

import { isPUTLivechatPriority } from './omnichannel.js';

describe('isPUTLivechatPriority', () => {
	it('should accept either a name or a reset flag', () => {
		assert.ok(isPUTLivechatPriority({ name: 'Very low' }));
		assert.ok(isPUTLivechatPriority({ reset: true }));
	});

	it('should reject an empty body, both parameters together and unknown parameters', () => {
		assert.strictEqual(isPUTLivechatPriority({}), false);
		assert.strictEqual(isPUTLivechatPriority({ name: 'Very low', reset: true }), false);
		assert.strictEqual(isPUTLivechatPriority({ name: 'Very low', required: true }), false);
	});
});
