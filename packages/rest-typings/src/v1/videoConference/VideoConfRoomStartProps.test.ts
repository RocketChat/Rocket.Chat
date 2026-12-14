import assert from 'node:assert';
import { describe, it } from 'node:test';

import { isVideoConfRoomStartProps } from './VideoConfRoomStartProps';

describe('isVideoConfRoomStartProps', () => {
	it('accepts a link, with or without the ringing choice', () => {
		assert.equal(isVideoConfRoomStartProps({ conferenceRoomId: 'link-1' }), true);
		assert.equal(isVideoConfRoomStartProps({ conferenceRoomId: 'link-1', allowRinging: true }), true);
		assert.equal(isVideoConfRoomStartProps({ conferenceRoomId: 'link-1', allowRinging: false }), true);
	});

	it('rejects a missing link', () => {
		assert.equal(isVideoConfRoomStartProps({ allowRinging: true }), false);
	});

	it('rejects an extra property', () => {
		assert.equal(isVideoConfRoomStartProps({ conferenceRoomId: 'link-1', roomId: 'room-1' }), false);
		assert.equal(isVideoConfRoomStartProps({ conferenceRoomId: 'link-1', title: 'Weekly sync' }), false);
	});

	it('rejects values of the wrong type', () => {
		assert.equal(isVideoConfRoomStartProps({ conferenceRoomId: {} }), false);
		assert.equal(isVideoConfRoomStartProps({ conferenceRoomId: ['link-1'] }), false);
		assert.equal(isVideoConfRoomStartProps({ conferenceRoomId: 'link-1', allowRinging: 'yes' }), false);
	});
});
