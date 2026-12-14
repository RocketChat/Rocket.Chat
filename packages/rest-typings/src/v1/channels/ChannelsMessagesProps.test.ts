import assert from 'node:assert';
import { describe, it } from 'node:test';

import { isChannelsMessagesProps } from './ChannelsMessagesProps';

describe('ChannelsMessagesProps (definition/rest/v1)', () => {
	describe('isChannelsMessagesProps', () => {
		it('should return true if roomId is provided', () => {
			assert.equal(isChannelsMessagesProps({ roomId: 'GENERAL' }), true);
		});

		it('should return true if roomName is provided', () => {
			assert.equal(isChannelsMessagesProps({ roomName: 'general' }), true);
		});

		it('should return true if roomName is provided with filters and pagination', () => {
			assert.equal(isChannelsMessagesProps({ roomName: 'general', pinned: 'true', count: 10, offset: 0, sort: '{"ts":-1}' }), true);
		});

		it('should return false if neither roomId nor roomName is provided', () => {
			assert.equal(isChannelsMessagesProps({ pinned: 'true' }), false);
		});

		it('should return false if both roomId and roomName are provided', () => {
			assert.equal(isChannelsMessagesProps({ roomId: 'GENERAL', roomName: 'general' }), false);
		});

		it('should return false if an unknown property is provided', () => {
			assert.equal(isChannelsMessagesProps({ roomName: 'general', unknown: 'value' }), false);
		});
	});
});
