import assert from 'node:assert';
import { describe, it } from 'node:test';

import { isDmMessagesOthersProps } from './DmMessagesOthersProps';

describe('DmMessagesOthersProps (definition/rest/v1)', () => {
	describe('isDmMessagesOthersProps', () => {
		it('should return true with roomId', () => {
			assert.equal(isDmMessagesOthersProps({ roomId: 'roomId' }), true);
		});

		it('should return true with every param the handler reads, as query strings', () => {
			assert.equal(isDmMessagesOthersProps({ roomId: 'roomId', sort: '{"ts":1}', count: '25', offset: '0' }), true);
		});

		it('should return true with an extra param', () => {
			assert.equal(isDmMessagesOthersProps({ roomId: 'roomId', fields: '{"msg":1}' }), true);
		});

		it('should return false without roomId', () => {
			assert.equal(isDmMessagesOthersProps({}), false);
			assert.equal(isDmMessagesOthersProps({ count: '25' }), false);
		});
	});
});
