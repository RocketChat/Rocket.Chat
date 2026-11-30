import { UserStatus } from '@rocket.chat/core-typings';
import type { Db } from 'mongodb';

import { UsersRaw } from './Users';

const findOne = jest.fn();
const findOneAndUpdate = jest.fn();
const updateOne = jest.fn();

const users = new UsersRaw({
	collection: () => ({ findOne, findOneAndUpdate, updateOne, createIndexes: jest.fn().mockResolvedValue(undefined) }),
} as unknown as Db);

describe('UsersRaw', () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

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

	describe('setServiceDataById', () => {
		it('should omit undefined fields so persisted OAuth fields are not overwritten with null', async () => {
			await users.setServiceDataById('alice', 'google', {
				id: 'g-1',
				accessToken: 'new-token',
				refreshToken: undefined,
				email: undefined,
			});

			expect(updateOne).toHaveBeenCalledTimes(1);
			const [filter, update] = updateOne.mock.calls[0];
			expect(filter).toEqual({ _id: 'alice' });
			expect(update).toStrictEqual({
				$set: {
					'services.google.id': 'g-1',
					'services.google.accessToken': 'new-token',
					'_updatedAt': expect.any(Date),
				},
			});
		});

		it('should keep explicit null and falsy field values', async () => {
			await users.setServiceDataById('alice', 'google', {
				id: 'g-1',
				verified: false,
				loginCount: 0,
				nickname: '',
				revokedAt: null,
			});

			expect(updateOne).toHaveBeenCalledTimes(1);
			expect(updateOne.mock.calls[0][1]).toEqual({
				$set: {
					'services.google.id': 'g-1',
					'services.google.verified': false,
					'services.google.loginCount': 0,
					'services.google.nickname': '',
					'services.google.revokedAt': null,
					'_updatedAt': expect.any(Date),
				},
			});
		});

		it('should return a no-op UpdateResult without writing when no defined fields are provided', async () => {
			const result = await users.setServiceDataById('alice', 'google', {
				refreshToken: undefined,
				metadata: { nested: { omitted: undefined } },
			});

			expect(updateOne).not.toHaveBeenCalled();
			expect(result).toEqual({
				acknowledged: true,
				matchedCount: 0,
				modifiedCount: 0,
				upsertedCount: 0,
				upsertedId: null,
			});
		});

		it('should recursively omit undefined fields, all-undefined objects, and undefined array items while preserving nested Dates, nulls, and explicit empty objects', async () => {
			const expiresAt = new Date('2026-12-01T00:00:00.000Z');
			const issuedAt = new Date('2026-11-30T00:00:00.000Z');

			await users.setServiceDataById('alice', 'google', {
				id: 'g-1',
				expiresAt,
				profile: { issuedAt },
				name: { givenName: 'Alice', familyName: undefined, middleName: null },
				metadata: { omitted: undefined },
				explicitEmpty: {},
				emails: [{ value: 'alice@example.com', type: undefined }, { type: undefined }, undefined, null],
			});

			expect(updateOne).toHaveBeenCalledTimes(1);
			expect(updateOne.mock.calls[0][1]).toStrictEqual({
				$set: {
					'services.google.id': 'g-1',
					'services.google.expiresAt': expiresAt,
					'services.google.profile': { issuedAt },
					'services.google.name': { givenName: 'Alice', middleName: null },
					'services.google.explicitEmpty': {},
					'services.google.emails': [{ value: 'alice@example.com' }, null],
					'_updatedAt': expect.any(Date),
				},
			});
		});
	});
});
