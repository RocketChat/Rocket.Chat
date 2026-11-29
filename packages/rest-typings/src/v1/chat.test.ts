import assert from 'node:assert';
import { describe, it } from 'node:test';

import { isChatGetDiscussionsProps } from './chat';

describe('chat query params (definition/rest/v1)', () => {
	describe('isChatGetDiscussionsProps', () => {
		it('should return true with sort', () => {
			assert.equal(isChatGetDiscussionsProps({ roomId: 'GENERAL', sort: '{"ts":1}' }), true);
		});

		it('should return true with every param the handler reads, as query strings', () => {
			assert.equal(isChatGetDiscussionsProps({ roomId: 'GENERAL', text: 'hello', count: '25', offset: '0', sort: '{"ts":1}' }), true);
		});

		it('should return false with an extra param', () => {
			assert.equal(isChatGetDiscussionsProps({ roomId: 'GENERAL', fields: '{"msg":1}' }), false);
		});
	});
});
