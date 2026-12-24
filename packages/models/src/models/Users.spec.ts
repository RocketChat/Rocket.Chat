import { UserStatus } from '@rocket.chat/core-typings';
import type { Db } from 'mongodb';

import { UsersRaw } from './Users';

const find = jest.fn();
const findOne = jest.fn();
const findOneAndUpdate = jest.fn();
const updateOne = jest.fn();

const users = new UsersRaw({
	collection: () => ({ find, findOne, findOneAndUpdate, updateOne, createIndexes: jest.fn().mockResolvedValue(undefined) }),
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

	it('should find a user by hashed resume token, reading only the matched token', async () => {
		await users.findOneByHashedResumeToken('hashed');

		expect(findOne.mock.lastCall).toEqual([
			{ 'services.resume.loginTokens.hashedToken': 'hashed' },
			{ projection: { 'services.resume.loginTokens.$': 1 } },
		]);
	});

	it('should find a user by hashed or plain resume token, reading every login token', async () => {
		await users.findOneByHashedOrPlainResumeToken('hashed', 'plain');

		expect(findOne.mock.lastCall).toEqual([
			{ $or: [{ 'services.resume.loginTokens.hashedToken': 'hashed' }, { 'services.resume.loginTokens.token': 'plain' }] },
			{ projection: { 'services.resume.loginTokens': 1 } },
		]);
	});

	it('should add the hashed copy of a resume token only while the plain token is still there, without touching _updatedAt', async () => {
		const when = new Date();

		await users.addHashedResumeToken('alice', 'plain', { hashedToken: 'hashed', when });

		expect(updateOne.mock.lastCall).toEqual([
			{ '_id': 'alice', 'services.resume.loginTokens.token': 'plain' },
			{ $addToSet: { 'services.resume.loginTokens': { hashedToken: 'hashed', when } } },
		]);
	});

	it('should pull a plain resume token without touching _updatedAt', async () => {
		await users.removePlainResumeToken('alice', 'plain');

		expect(updateOne.mock.lastCall).toEqual([{ _id: 'alice' }, { $pull: { 'services.resume.loginTokens': { token: 'plain' } } }]);
	});

	it('should pull a login token stored hashed or plain without touching _updatedAt', async () => {
		await users.unsetOneLoginTokenHashedOrPlain('alice', 'token');

		expect(updateOne.mock.lastCall).toEqual([
			{ _id: 'alice' },
			{ $pull: { 'services.resume.loginTokens': { $or: [{ hashedToken: 'token' }, { token: 'token' }] } } },
		]);
	});

	it('should set the bcrypt password hash without touching _updatedAt', async () => {
		await users.setBcryptPasswordHash('alice', 'hash');

		expect(updateOne.mock.lastCall).toEqual([{ _id: 'alice' }, { $set: { 'services.password.bcrypt': 'hash' } }]);
	});
});
