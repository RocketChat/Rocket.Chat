import { UserStatus } from '@rocket.chat/core-typings';
import type { Db } from 'mongodb';

import { UsersRaw } from './Users';

const find = jest.fn();
const findOne = jest.fn();
const findOneAndUpdate = jest.fn();

const users = new UsersRaw({
	collection: () => ({ find, findOne, findOneAndUpdate, createIndexes: jest.fn().mockResolvedValue(undefined) }),
} as unknown as Db);

describe('UsersRaw', () => {
	it('should return only the fields presence.status listeners read after a presence update', async () => {
		await users.updatePresenceAndStatus('alice', { status: UserStatus.ONLINE });

		expect(findOneAndUpdate.mock.calls[0][2]).toEqual({
			returnDocument: 'after',
			projection: {
				_id: 1,
				username: 1,
				name: 1,
				status: 1,
				statusText: 1,
				statusSource: 1,
				statusExpiresAt: 1,
				roles: 1,
				xmppFederation: 1,
			},
		});
	});

	it('should leave out the room lists of a user read without a projection', async () => {
		await users.findOneById('alice');

		expect(findOne.mock.calls[0][1].projection).toEqual({ __rooms: 0, roomRolePriorities: 0 });
	});

	it('should look a user of this server up without case through the username_insensitive index', async () => {
		await users.findOneLocalByUsernameIgnoringCase('alice@corp.example', { projection: { _id: 1 }, collation: { locale: 'fr' } });

		expect(findOne.mock.lastCall?.[0]).toEqual({ username: 'alice@corp.example', federated: { $ne: true } });
		expect(findOne.mock.lastCall?.[1]).toMatchObject({ projection: { _id: 1 }, collation: { locale: 'en', strength: 2 } });
	});

	it('should look usernames up without case through the username_insensitive index', () => {
		// oxlint-disable-next-line testing-library/await-async-queries, testing-library/prefer-explicit-assert -- a model method returning a cursor, not a DOM query
		users.findByUsernamesIgnoringCase(['Alice@Corp.Example', ''], { projection: { username: 1 }, collation: { locale: 'fr' } });

		expect(find.mock.calls[0][0]).toEqual({ username: { $in: ['Alice@Corp.Example'] } });
		expect(find.mock.calls[0][1]).toMatchObject({ projection: { username: 1 }, collation: { locale: 'en', strength: 2 } });
	});

	it('matches a returning IRC user by their stable username when their nick or host changes', async () => {
		await users.loginIrcUser({ username: 'alice', nick: 'new-nick', host: 'new.example.org' });

		expect(findOneAndUpdate.mock.lastCall).toMatchObject([
			{ 'profile.irc.username': 'alice' },
			{ $set: { 'status': UserStatus.ONLINE, 'profile.irc.nick': 'new-nick', 'profile.irc.hostname': 'new.example.org' } },
			{ projection: { _id: 1 } },
		]);
	});
});
