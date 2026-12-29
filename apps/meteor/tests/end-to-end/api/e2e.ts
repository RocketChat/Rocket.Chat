import { after, before, describe, it } from 'node:test';

import type { Credentials } from '@rocket.chat/api-client';
import type { IRoom, ISubscription, IUser, IUserE2EKey } from '@rocket.chat/core-typings';
import { expect } from 'chai';

import { api, getCredentials, request } from '../../data/api-data';
import { withDatabase } from '../../data/database.helper';
import { updateSetting } from '../../data/permissions.helper';
import { actionRoom, createRoom, getRoomInfo, getSubscriptionByRoomId } from '../../data/rooms.helper';
import { password } from '../../data/user';
import type { TestUser } from '../../data/users.helper';
import { createUser, deleteUser, login } from '../../data/users.helper';

describe('[E2E]', () => {
	const run = Date.now();
	let owner: TestUser<IUser>;
	let member: TestUser<IUser>;
	let outsider: TestUser<IUser>;
	let ownerCredentials: Credentials;
	let memberCredentials: Credentials;
	let outsiderCredentials: Credentials;
	let room: IRoom;

	const memberKeys = [{ type: 'xwing', public_key: 'member-post-quantum-public-key', private_key: 'member-post-quantum-private-key' }];
	const memberPublicKeys = [
		{ type: 'rsa', public_key: 'member-public-key' },
		{ type: 'xwing', public_key: 'member-post-quantum-public-key' },
	];

	const setKeys = (userCredentials: Credentials, publicKey: string, keys?: IUserE2EKey[]) =>
		request
			.post(api('e2e.setUserPublicAndPrivateKeys'))
			.set(userCredentials)
			.send({ public_key: publicKey, private_key: `private-${publicKey}`, keys })
			.expect(200);

	const usersWithoutKey = async (userCredentials: Credentials) => {
		const res = await request.get(api('e2e.getUsersOfRoomWithoutKey')).set(userCredentials).query({ rid: room._id }).expect(200);
		return res.body.users as Pick<IUser, '_id' | 'e2e'>[];
	};

	const usersWaitingForKey = async (userCredentials: Credentials) => {
		const res = await request
			.get(api('e2e.fetchUsersWaitingForGroupKey'))
			.set(userCredentials)
			.query({ roomIds: [room._id] })
			.expect(200);
		return res.body.usersWaitingForE2EKeys as Record<string, { _id: string; public_key: string }[]>;
	};

	const queuedUsers = async () => {
		const { room: roomInfo } = await getRoomInfo(room._id);
		return roomInfo?.usersWaitingForE2EKeys?.map(({ userId }) => userId) ?? [];
	};

	before((_t, done) => getCredentials(done));

	before(async () => {
		await updateSetting('E2E_Enable', true);
		[owner, member, outsider] = await Promise.all([createUser(), createUser(), createUser()]);
		[ownerCredentials, memberCredentials, outsiderCredentials] = await Promise.all([
			login(owner.username, password),
			login(member.username, password),
			login(outsider.username, password),
		]);
		await Promise.all([setKeys(ownerCredentials, 'owner-public-key'), setKeys(memberCredentials, 'member-public-key', memberKeys)]);
		room = (
			await createRoom({
				type: 'p',
				name: `e2e-keys-${Date.now()}`,
				members: [member.username],
				extraData: { encrypted: true },
				credentials: ownerCredentials,
			})
		).body.group;
	});

	after(async () => {
		await Promise.all([
			updateSetting('E2E_Enable', false),
			actionRoom({ action: 'delete', type: 'p', roomId: room._id, overrideCredentials: ownerCredentials }),
		]);
		await Promise.all([deleteUser(owner), deleteUser(member), deleteUser(outsider)]);
	});

	describe('[/e2e.fetchMyKeys]', () => {
		it('should return the RSA key pair in the key list and in the deprecated fields', async () => {
			const res = await request.get(api('e2e.fetchMyKeys')).set(memberCredentials).expect(200);

			expect(res.body).to.deep.include({
				public_key: 'member-public-key',
				private_key: 'private-member-public-key',
				keys: [{ type: 'rsa', public_key: 'member-public-key', private_key: 'private-member-public-key' }, ...memberKeys],
			});
		});

		it('should return no keys for a user who stored no key', async () => {
			const res = await request.get(api('e2e.fetchMyKeys')).set(outsiderCredentials).expect(200);

			expect(res.body).to.not.have.any.keys('public_key', 'private_key', 'keys');
		});
	});

	describe('[/e2e.setUserPublicAndPrivateKeys]', () => {
		const replaceKeys = (userCredentials: Credentials, body: object) =>
			request
				.post(api('e2e.setUserPublicAndPrivateKeys'))
				.set(userCredentials)
				.send({ ...body, force: true });

		const fetchKeys = async (userCredentials: Credentials) =>
			(await request.get(api('e2e.fetchMyKeys')).set(userCredentials).expect(200)).body.keys;

		const newOwnerKey = { type: 'rsa', public_key: 'owner-public-key', private_key: 'new-private-key' };
		const newMemberKeys = [
			{ type: 'rsa', public_key: 'member-public-key', private_key: 'new-private-key' },
			...memberKeys.map((key) => ({ ...key, private_key: 'new-post-quantum-private-key' })),
		];

		it('should replace the RSA key pair of a user who has only that pair, from the deprecated fields', async () => {
			const { public_key, private_key } = newOwnerKey;
			await replaceKeys(ownerCredentials, { public_key, private_key }).expect(200);

			expect(await fetchKeys(ownerCredentials)).to.deep.equal([newOwnerKey]);
		});

		it('should replace no key when the request does not have every type of key that the user has', async () => {
			const keys = await fetchKeys(memberCredentials);

			const res = await replaceKeys(memberCredentials, { public_key: 'member-public-key', private_key: 'new-private-key' }).expect(400);

			expect(res.body).to.have.property('error', 'error-e2e-keys-missing');
			expect(await fetchKeys(memberCredentials)).to.deep.equal(keys);
		});

		it('should replace all the keys of the user when the request has every type of key', async () => {
			await replaceKeys(memberCredentials, { keys: newMemberKeys }).expect(200);

			expect(await fetchKeys(memberCredentials)).to.deep.equal(newMemberKeys);
		});

		it('should fail when the request has no RSA key pair', async () => {
			const res = await replaceKeys(memberCredentials, { keys: memberKeys }).expect(400);

			expect(res.body).to.have.property('errorType', 'error-invalid-params');
		});
	});

	describe('[/e2e.addUserKey]', () => {
		let outsiderRoom: IRoom;

		const addKey = (publicKey: string, type = 'xwing') =>
			request
				.post(api('e2e.addUserKey'))
				.set(outsiderCredentials)
				.send({ type, public_key: publicKey, private_key: `private-${publicKey}` });

		before(async () => {
			outsiderRoom = (
				await createRoom({
					type: 'p',
					name: `e2e-add-key-${Date.now()}`,
					extraData: { encrypted: true },
					credentials: outsiderCredentials,
				})
			).body.group;
		});

		after(() => actionRoom({ action: 'delete', type: 'p', roomId: outsiderRoom._id, overrideCredentials: outsiderCredentials }));

		it('should fail when the key is an RSA key', async () => {
			const res = await addKey('rsa-public-key', 'rsa').expect(400);

			expect(res.body).to.have.property('errorType', 'error-invalid-params');
		});

		it('should queue the user again to receive the key of an encrypted room when the key is added', async () => {
			const queue = async () => (await getRoomInfo(outsiderRoom._id)).room?.usersWaitingForE2EKeys ?? [];
			await setKeys(outsiderCredentials, 'outsider-public-key');
			const [queued] = await queue();

			await addKey('first-public-key').expect(200);

			const queuedAgain = await queue();
			expect(queuedAgain.map(({ userId }) => userId)).to.deep.equal([outsider._id]);
			expect(queuedAgain[0].ts).to.not.equal(queued.ts);
		});

		it('should keep and return the first key when the user adds a second key of the same type', async () => {
			const res = await addKey('second-public-key').expect(200);

			expect(res.body.key).to.deep.equal({ type: 'xwing', public_key: 'first-public-key', private_key: 'private-first-public-key' });
		});
	});

	describe('[/e2e.setRoomKeyID]', () => {
		it('should store the key ID on the room when a member sets it', async () => {
			await request.post(api('e2e.setRoomKeyID')).set(ownerCredentials).send({ rid: room._id, keyID: 'first-key-id' }).expect(200);

			expect((await getRoomInfo(room._id)).room).to.have.property('e2eKeyId', 'first-key-id');
		});

		it('should keep the first key ID when a member sets another one', async () => {
			const res = await request
				.post(api('e2e.setRoomKeyID'))
				.set(memberCredentials)
				.send({ rid: room._id, keyID: 'second-key-id', key: 'second-key' })
				.expect(400);

			expect(res.body).to.have.property('errorType', 'error-room-e2e-key-already-exists');
			expect((await getRoomInfo(room._id)).room).to.have.property('e2eKeyId', 'first-key-id');
			expect(await getSubscriptionByRoomId(room._id, memberCredentials)).to.not.have.property('E2EKey');
		});

		it('should store the key ID and the key of the caller in one request', async () => {
			const { group } = (
				await createRoom({
					type: 'p',
					name: `e2e-one-request-${Date.now()}`,
					extraData: { encrypted: true },
					credentials: ownerCredentials,
				})
			).body;

			await request
				.post(api('e2e.setRoomKeyID'))
				.set(ownerCredentials)
				.send({ rid: group._id, keyID: 'key-id', key: 'owner-key' })
				.expect(200);

			expect((await getRoomInfo(group._id)).room).to.have.property('e2eKeyId', 'key-id');
			expect(await getSubscriptionByRoomId(group._id, ownerCredentials)).to.have.property('E2EKey', 'owner-key');
			await actionRoom({ action: 'delete', type: 'p', roomId: group._id, overrideCredentials: ownerCredentials });
		});

		it('should fail if the user is not in the room', async () => {
			const res = await request
				.post(api('e2e.setRoomKeyID'))
				.set(outsiderCredentials)
				.send({ rid: room._id, keyID: 'outsider-key-id' })
				.expect(400);

			expect(res.body).to.have.property('errorType', 'error-invalid-room');
		});
	});

	describe('[/e2e.getUsersOfRoomWithoutKey]', () => {
		it('should list the members who have a public key but no room key', async () => {
			const users = await usersWithoutKey(ownerCredentials);

			expect(users.map(({ _id }) => _id)).to.have.members([owner._id, member._id]);
			expect(users.find(({ _id }) => _id === member._id)).to.have.nested.property('e2e.public_key', 'member-public-key');
		});

		it('should list only the type and the public key of each key in the key list of a member', async () => {
			const users = await usersWithoutKey(ownerCredentials);

			expect(users.find(({ _id }) => _id === member._id)?.e2e?.keys).to.deep.equal(memberPublicKeys);
			expect(users.find(({ _id }) => _id === owner._id)?.e2e?.keys).to.deep.equal([{ type: 'rsa', public_key: 'owner-public-key' }]);
		});

		it('should fail if the user cannot access the room', async () => {
			const res = await request.get(api('e2e.getUsersOfRoomWithoutKey')).set(outsiderCredentials).query({ rid: room._id }).expect(400);

			expect(res.body).to.have.property('errorType', 'error-invalid-room');
		});
	});

	describe('[/e2e.updateGroupKey]', () => {
		it("should store the caller's own room key on their subscription", async () => {
			await request
				.post(api('e2e.updateGroupKey'))
				.set(ownerCredentials)
				.send({ rid: room._id, uid: owner._id, key: `owner-room-key-${run}` })
				.expect(200);

			expect(await getSubscriptionByRoomId(room._id, ownerCredentials)).to.have.property('E2EKey', `owner-room-key-${run}`);
			expect((await usersWithoutKey(ownerCredentials)).map(({ _id }) => _id)).to.deep.equal([member._id]);
		});

		it('should store the key as a suggestion when the caller sets it for another member', async () => {
			await request
				.post(api('e2e.updateGroupKey'))
				.set(ownerCredentials)
				.send({ rid: room._id, uid: member._id, key: `suggested-for-member-${run}` })
				.expect(200);

			const subscription = await getSubscriptionByRoomId(room._id, memberCredentials);
			expect(subscription).to.have.property('E2ESuggestedKey', `suggested-for-member-${run}`);
			expect(subscription).to.not.have.property('E2EKey');
		});
	});

	describe('[/e2e.acceptSuggestedGroupKey]', () => {
		it('should make the suggested key the room key of the member who accepts it', async () => {
			await request.post(api('e2e.acceptSuggestedGroupKey')).set(memberCredentials).send({ rid: room._id }).expect(200);

			const subscription = await getSubscriptionByRoomId(room._id, memberCredentials);
			expect(subscription).to.have.property('E2EKey', `suggested-for-member-${run}`);
			expect(subscription).to.not.have.property('E2ESuggestedKey');
		});

		it('should fail when there is no suggested key to accept', async () => {
			const res = await request.post(api('e2e.acceptSuggestedGroupKey')).set(memberCredentials).send({ rid: room._id }).expect(400);

			expect(res.body).to.have.property('errorType', 'error-no-suggested-key-available');
		});
	});

	describe('a key suggested to a member who already has the room key', () => {
		it('should be ignored', async () => {
			await request
				.post(api('e2e.updateGroupKey'))
				.set(ownerCredentials)
				.send({ rid: room._id, uid: member._id, key: `unneeded-${run}` })
				.expect(200);
			await request
				.post(api('e2e.provideUsersSuggestedGroupKeys'))
				.set(ownerCredentials)
				.send({ usersSuggestedGroupKeys: { [room._id]: [{ _id: member._id, key: `unneeded-${run}` }] } })
				.expect(200);

			const subscription = await getSubscriptionByRoomId(room._id, memberCredentials);
			expect(subscription).to.have.property('E2EKey', `suggested-for-member-${run}`);
			expect(subscription).to.not.have.property('E2ESuggestedKey');
		});
	});

	describe('[/e2e.rejectSuggestedGroupKey]', () => {
		before(() =>
			request
				.post(api('e2e.resetRoomKey'))
				.set(ownerCredentials)
				.send({ rid: room._id, e2eKey: `owner-key-for-reject-${run}`, e2eKeyId: 'key-id-reject' }),
		);

		it('should drop the suggestion and queue the member to receive another key', async () => {
			await request
				.post(api('e2e.provideUsersSuggestedGroupKeys'))
				.set(ownerCredentials)
				.send({ usersSuggestedGroupKeys: { [room._id]: [{ _id: member._id, key: `second-suggestion-${run}` }] } })
				.expect(200);
			expect(await queuedUsers()).to.not.include(member._id);

			await request.post(api('e2e.rejectSuggestedGroupKey')).set(memberCredentials).send({ rid: room._id }).expect(200);

			expect(await getSubscriptionByRoomId(room._id, memberCredentials)).to.not.have.property('E2ESuggestedKey');
			expect(await queuedUsers()).to.include(member._id);
		});
	});

	describe('[/e2e.fetchUsersWaitingForGroupKey]', () => {
		before(() =>
			request
				.post(api('e2e.resetRoomKey'))
				.set(ownerCredentials)
				.send({ rid: room._id, e2eKey: `owner-key-2-${run}`, e2eKeyId: 'key-id-2' }),
		);

		it('should list the other members who still need the room key, with their public keys', async () => {
			expect(await usersWaitingForKey(ownerCredentials)).to.deep.equal({
				[room._id]: [{ _id: member._id, public_key: 'member-public-key', keys: memberPublicKeys }],
			});
		});

		describe('while 50 members who have only an RSA key also wait', () => {
			const ids = Array.from({ length: 50 }, (_, index) => `0-e2e-${run}-${index}`);

			before(() =>
				withDatabase(async (db) => {
					await db
						.collection<Pick<IUser, '_id' | 'username' | 'e2e'>>('users')
						.insertMany(ids.map((_id) => ({ _id, username: _id, e2e: { public_key: 'rsa', private_key: 'rsa' } })));
					await db
						.collection<Pick<ISubscription, '_id' | 'rid' | 'u'>>('rocketchat_subscription')
						.insertMany(ids.map((_id) => ({ _id, rid: room._id, u: { _id, username: _id } })));
				}),
			);

			after(() =>
				withDatabase(async (db) => {
					await db.collection<Pick<ISubscription, '_id'>>('rocketchat_subscription').deleteMany({ _id: { $in: ids } });
					await db.collection<Pick<IUser, '_id'>>('users').deleteMany({ _id: { $in: ids } });
				}),
			);

			it('should list the member who has a post-quantum key', async () => {
				const users = (await usersWaitingForKey(ownerCredentials))[room._id];

				expect(users).to.have.lengthOf(50);
				expect(users.map(({ _id }) => _id)).to.include(member._id);
			});
		});

		describe('while E2E encryption is disabled', () => {
			before(() => updateSetting('E2E_Enable', false));

			after(() => updateSetting('E2E_Enable', true));

			it('should list nobody', async () => {
				expect(await usersWaitingForKey(ownerCredentials)).to.deep.equal({});
			});
		});
	});

	describe('[/e2e.provideUsersSuggestedGroupKeys]', () => {
		it('should ignore the keys a user provides for a room they cannot access', async () => {
			await request
				.post(api('e2e.provideUsersSuggestedGroupKeys'))
				.set(outsiderCredentials)
				.send({ usersSuggestedGroupKeys: { [room._id]: [{ _id: member._id, key: `from-outsider-${run}` }] } })
				.expect(200);

			expect(await getSubscriptionByRoomId(room._id, memberCredentials)).to.not.have.property('E2ESuggestedKey');
		});

		it('should suggest the provided key to each waiting member and take them out of the queue', async () => {
			await request
				.post(api('e2e.updateGroupKey'))
				.set(ownerCredentials)
				.send({ rid: room._id, uid: member._id, key: `rejected-key-${run}` })
				.expect(200);
			await request.post(api('e2e.rejectSuggestedGroupKey')).set(memberCredentials).send({ rid: room._id }).expect(200);
			expect(await queuedUsers()).to.include(member._id);

			await request
				.post(api('e2e.provideUsersSuggestedGroupKeys'))
				.set(ownerCredentials)
				.send({ usersSuggestedGroupKeys: { [room._id]: [{ _id: member._id, key: `provided-key-${run}` }] } })
				.expect(200);

			expect(await getSubscriptionByRoomId(room._id, memberCredentials)).to.have.property('E2ESuggestedKey', `provided-key-${run}`);
			expect(await queuedUsers()).to.not.include(member._id);
		});
	});

	describe('[/e2e.resetRoomKey]', () => {
		it('should fail if the member does not have the toggle-room-e2e-encryption permission', async () => {
			await request
				.post(api('e2e.resetRoomKey'))
				.set(memberCredentials)
				.send({ rid: room._id, e2eKey: `member-key-${run}`, e2eKeyId: 'member-key-id' })
				.expect(403);

			expect((await getRoomInfo(room._id)).room).to.have.property('e2eKeyId', 'key-id-2');
		});

		it("should replace the room key ID and the owner's room key, and clear the keys of the other members", async () => {
			await request
				.post(api('e2e.resetRoomKey'))
				.set(ownerCredentials)
				.send({ rid: room._id, e2eKey: `owner-key-3-${run}`, e2eKeyId: 'key-id-3' })
				.expect(200);

			expect((await getRoomInfo(room._id)).room).to.have.property('e2eKeyId', 'key-id-3');
			expect(await getSubscriptionByRoomId(room._id, ownerCredentials)).to.have.property('E2EKey', `owner-key-3-${run}`);
			expect(await getSubscriptionByRoomId(room._id, memberCredentials)).to.not.have.any.keys('E2EKey', 'E2ESuggestedKey');
		});

		describe('with the key ID that the caller expects the room to have', () => {
			const resetFrom = (currentE2eKeyId: string) =>
				request
					.post(api('e2e.resetRoomKey'))
					.set(ownerCredentials)
					.send({ rid: room._id, e2eKey: `owner-key-4-${run}`, e2eKeyId: 'key-id-4', currentE2eKeyId });

			it('should fail when the room has another key ID', async () => {
				await resetFrom('key-id-2').expect(400);

				expect((await getRoomInfo(room._id)).room).to.have.property('e2eKeyId', 'key-id-3');
				expect(await getSubscriptionByRoomId(room._id, ownerCredentials)).to.have.property('E2EKey', `owner-key-3-${run}`);
			});

			it('should replace the key when the room has that key ID', async () => {
				await resetFrom('key-id-3').expect(200);

				expect((await getRoomInfo(room._id)).room).to.have.property('e2eKeyId', 'key-id-4');
				expect(await getSubscriptionByRoomId(room._id, ownerCredentials)).to.have.property('E2EKey', `owner-key-4-${run}`);
			});
		});

		describe('by a member without the permission', () => {
			const postQuantumKey = `key-id-5.xwing.${run}.AAAA`;

			const storeKey = (key: string, rid = room._id) =>
				request.post(api('e2e.updateGroupKey')).set(memberCredentials).send({ rid, uid: member._id, key }).expect(200);

			const replaceKey = (e2eKey: string, e2eKeyId: string, currentE2eKeyId: string, rid = room._id) =>
				request.post(api('e2e.resetRoomKey')).set(memberCredentials).send({ rid, e2eKey, e2eKeyId, currentE2eKeyId });

			it('should fail when the member has no room key', async () => {
				await replaceKey(postQuantumKey, 'key-id-5', 'key-id-4').expect(403);

				expect((await getRoomInfo(room._id)).room).to.have.property('e2eKeyId', 'key-id-4');
			});

			it('should fail in a room created with a post-quantum room key, even after the member stores an RSA room key', async () => {
				const { group } = (
					await createRoom({
						type: 'p',
						name: `e2e-post-quantum-${Date.now()}`,
						members: [member.username],
						extraData: { encrypted: true },
						credentials: ownerCredentials,
					})
				).body;
				await request
					.post(api('e2e.setRoomKeyID'))
					.set(ownerCredentials)
					.send({ rid: group._id, keyID: 'key-id', key: `key-id.xwing.${run}.AAAA` })
					.expect(200);
				await storeKey(`member-rsa-key-${run}`, group._id);

				await replaceKey(postQuantumKey, 'key-id-5', 'key-id', group._id).expect(403);

				expect((await getRoomInfo(group._id)).room).to.have.property('e2eKeyId', 'key-id');
				await actionRoom({ action: 'delete', type: 'p', roomId: group._id, overrideCredentials: ownerCredentials });
			});

			it('should replace an RSA room key with a post-quantum room key', async () => {
				await storeKey(`member-rsa-key-${run}`);

				await replaceKey(postQuantumKey, 'key-id-5', 'key-id-4').expect(200);

				expect((await getRoomInfo(room._id)).room).to.have.property('e2eKeyId', 'key-id-5');
				expect(await getSubscriptionByRoomId(room._id, memberCredentials)).to.have.property('E2EKey', postQuantumKey);
				expect(await getSubscriptionByRoomId(room._id, ownerCredentials)).to.not.have.property('E2EKey');
			});

			it('should fail when the member stores an RSA room key again after the replacement', async () => {
				await storeKey(`member-rsa-key-2-${run}`);

				await replaceKey(`key-id-7.xwing.${run}.AAAA`, 'key-id-7', 'key-id-5').expect(403);

				expect((await getRoomInfo(room._id)).room).to.have.property('e2eKeyId', 'key-id-5');
			});

			describe('with post-quantum keys disabled', () => {
				before(() => updateSetting('E2E_Enable_Post_Quantum', false));
				after(() => updateSetting('E2E_Enable_Post_Quantum', true));

				it('should fail to replace a post-quantum room key with an RSA room key', async () => {
					await storeKey(postQuantumKey);

					await replaceKey(`member-rsa-key-3-${run}`, 'key-id-8', 'key-id-5').expect(403);

					expect((await getRoomInfo(room._id)).room).to.have.property('e2eKeyId', 'key-id-5');
				});
			});
		});
	});
});
