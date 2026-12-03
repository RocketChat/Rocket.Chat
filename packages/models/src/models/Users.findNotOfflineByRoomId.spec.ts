import { UserStatus } from '@rocket.chat/core-typings';
import type { IUser } from '@rocket.chat/core-typings';
import { MongoClient } from 'mongodb';
import type { Filter } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';

import { UsersRaw } from './Users';

const roomId = 'room';

const member = (_id: string, fields: Record<string, unknown> = {}) => ({
	_id,
	username: _id,
	active: true,
	status: UserStatus.ONLINE,
	__rooms: [roomId],
	...fields,
});

describe('UsersRaw.findNotOfflineByRoomId', () => {
	let mongo: MongoMemoryServer;
	let client: MongoClient;
	let users: UsersRaw;

	beforeAll(async () => {
		mongo = await MongoMemoryServer.create();
		client = await MongoClient.connect(mongo.getUri());
		const db = client.db('users_not_offline_by_room');
		users = new UsersRaw(db);

		await db
			.collection('users')
			.insertMany([
				member('online'),
				member('away', { status: UserStatus.AWAY }),
				member('busy', { status: UserStatus.BUSY }),
				member('offline', { status: UserStatus.OFFLINE }),
				member('disabled', { status: UserStatus.DISABLED }),
				member('in-another-room', { __rooms: ['another-room'] }),
				member('banned-from-room', { __rooms: [] }),
				member('deactivated', { active: false }),
				{ _id: 'without-username', active: true, status: UserStatus.ONLINE, __rooms: [roomId] },
			]);
	}, 60_000);

	afterAll(async () => {
		await client?.close();
		await mongo?.stop();
	});

	const idsOf = async (extraQuery?: Filter<IUser>) =>
		(await users.findNotOfflineByRoomId<Pick<IUser, '_id'>>(roomId, extraQuery, { projection: { _id: 1 } }).toArray())
			.map(({ _id }) => _id)
			.sort();

	it('should return the online, away and busy active members of the room', async () => {
		expect(await idsOf()).toEqual(['away', 'busy', 'online']);
	});

	it('should leave out the members the extra query excludes', async () => {
		expect(await idsOf({ _id: { $nin: ['online', 'busy'] } })).toEqual(['away']);
	});

	it('should return no one when the extra query matches no one', async () => {
		expect(await idsOf({ $nor: [{}] })).toEqual([]);
	});

	it('should return only the projected fields', async () => {
		const found = await users.findNotOfflineByRoomId(roomId, {}, { projection: { username: 1 } }).toArray();

		expect(found.map((user) => Object.keys(user).sort())).toEqual([
			['_id', 'username'],
			['_id', 'username'],
			['_id', 'username'],
		]);
	});
});
