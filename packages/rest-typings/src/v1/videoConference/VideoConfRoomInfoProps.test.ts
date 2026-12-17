import assert from 'node:assert';
import { describe, it } from 'node:test';

import { isVideoConfRoomInfoProps } from './VideoConfRoomInfoProps';

describe('isVideoConfRoomInfoProps', () => {
	it('accepts an address', () => {
		assert.equal(isVideoConfRoomInfoProps({ url: 'weekly-sync' }), true);
	});

	it('rejects a missing or empty address', () => {
		assert.equal(isVideoConfRoomInfoProps({}), false);
		assert.equal(isVideoConfRoomInfoProps({ url: '' }), false);
	});

	it('rejects an extra property', () => {
		assert.equal(isVideoConfRoomInfoProps({ url: 'weekly-sync', extra: 'extra' }), false);
	});

	it('rejects a value that is not a string', () => {
		assert.equal(isVideoConfRoomInfoProps({ url: {} }), false);
	});
});
