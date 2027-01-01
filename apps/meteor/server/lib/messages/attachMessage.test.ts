import { after, before, describe, it, mock } from 'node:test';

import type { IMessage, IRoom } from '@rocket.chat/core-typings';
import { expect } from 'chai';

const room = { _id: 'room-id', t: 'c', name: 'general' } as IRoom;

const message = {
	_id: 'message-id',
	rid: 'room-id',
	msg: 'Build passed',
	ts: new Date(),
	u: { _id: 'user-id', username: 'alice', name: 'Alice' },
} as IMessage;

describe('attachMessage', () => {
	let attachMessage: typeof import('./attachMessage').attachMessage;

	before(async () => {
		mock.module('../../settings/cached', { exports: { settings: { get: () => false } } });
		mock.module('../rooms/roomCoordinator', { exports: { roomCoordinator: { getRouteLink: () => '/channel/general' } } });
		mock.module('../utils/getUserAvatarURL', { exports: { getUserAvatarURL: (username: string) => `/avatar/${username}` } });
		({ attachMessage } = await import('./attachMessage'));
	});

	after(() => mock.restoreAll());

	it('should show the user as the author', () => {
		expect(attachMessage(message, room)).to.include({ author_name: 'alice', author_icon: '/avatar/alice' });
	});

	it('should show the alias and the custom avatar of the message as the author', () => {
		const attachment = attachMessage({ ...message, alias: 'Build Bot', avatar: 'https://ci.example/logo.png' }, room);

		expect(attachment).to.include({ author_name: 'Build Bot', author_icon: 'https://ci.example/logo.png' });
	});
});
