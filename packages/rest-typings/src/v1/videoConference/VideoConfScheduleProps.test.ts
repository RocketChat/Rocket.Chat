import assert from 'node:assert';
import { describe, it } from 'node:test';

import { isVideoConfScheduleProps } from './VideoConfScheduleProps';

const request = { email: 'requester@example.com', invitees: ['guest@example.com'], hosts: [], profile: 'video' };

/**
 * What this schema says that the others don't: the add-in always names a profile and its hosts, and the title is
 * the one thing it may leave out.
 */
describe('isVideoConfScheduleProps', () => {
	it('accepts a request with or without a title', () => {
		assert.equal(isVideoConfScheduleProps(request), true);
		assert.equal(isVideoConfScheduleProps({ ...request, title: 'Weekly sync' }), true);
	});

	// A meeting nobody else was invited to is still a meeting.
	it('accepts an empty invitee list', () => {
		assert.equal(isVideoConfScheduleProps({ ...request, invitees: [] }), true);
	});

	// Silence is not a default: the add-in showed the choice, so it has to report it.
	it('rejects a request that names no profile', () => {
		const { profile: _, ...withoutProfile } = request;

		assert.equal(isVideoConfScheduleProps(withoutProfile), false);
		assert.equal(isVideoConfScheduleProps({ ...request, profile: '' }), false);
	});

	it('rejects a request that does not list its hosts', () => {
		const { hosts: _, ...withoutHosts } = request;

		assert.equal(isVideoConfScheduleProps(withoutHosts), false);
	});

	it('rejects an empty address', () => {
		assert.equal(isVideoConfScheduleProps({ ...request, email: '' }), false);
		assert.equal(isVideoConfScheduleProps({ ...request, invitees: [''] }), false);
		assert.equal(isVideoConfScheduleProps({ ...request, hosts: [''] }), false);
	});
});
