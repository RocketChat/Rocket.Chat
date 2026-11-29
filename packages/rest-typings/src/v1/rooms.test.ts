import assert from 'node:assert';
import { describe, it } from 'node:test';

import { isRoomsGetDiscussionsProps, isRoomsGetProps, isRoomsInfoProps } from './rooms';

describe('rooms query params (definition/rest/v1)', () => {
	describe('isRoomsGetProps', () => {
		it('should return true with no params', () => {
			assert.equal(isRoomsGetProps({}), true);
		});

		it('should return true with updatedSince', () => {
			assert.equal(isRoomsGetProps({ updatedSince: '2024-01-31T12:00:00.000Z' }), true);
		});

		it('should return true with an extra param', () => {
			assert.equal(isRoomsGetProps({ updatedSince: '2024-01-31T12:00:00.000Z', fields: '{"name":1}' }), true);
		});
	});

	describe('isRoomsInfoProps', () => {
		it('should return true with roomId', () => {
			assert.equal(isRoomsInfoProps({ roomId: 'GENERAL' }), true);
		});

		it('should return true with roomName', () => {
			assert.equal(isRoomsInfoProps({ roomName: 'general' }), true);
		});

		it('should return true with roomId, roomName and the params the handler ignores', () => {
			assert.equal(isRoomsInfoProps({ roomId: 'GENERAL', roomName: 'general', sort: '{"name":1}', fields: '{"name":1}' }), true);
		});

		it('should return false with neither roomId nor roomName', () => {
			assert.equal(isRoomsInfoProps({}), false);
			assert.equal(isRoomsInfoProps({ sort: '{"name":1}' }), false);
		});
	});

	describe('isRoomsGetDiscussionsProps', () => {
		it('should return true with roomId', () => {
			assert.equal(isRoomsGetDiscussionsProps({ roomId: 'GENERAL' }), true);
		});

		it('should return true with every param the handler reads, as query strings', () => {
			assert.equal(isRoomsGetDiscussionsProps({ roomName: 'general', sort: '{"ts":-1}', count: '25', offset: '50' }), true);
		});

		it('should return true with an extra param', () => {
			assert.equal(isRoomsGetDiscussionsProps({ roomId: 'GENERAL', query: '{}' }), true);
		});

		it('should return false with neither roomId nor roomName', () => {
			assert.equal(isRoomsGetDiscussionsProps({ count: '25' }), false);
		});

		it('should return false with a count that is not a number', () => {
			assert.equal(isRoomsGetDiscussionsProps({ roomId: 'GENERAL', count: 'abc' }), false);
		});
	});
});
