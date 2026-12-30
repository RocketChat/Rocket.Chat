import { after, before, describe, it } from 'node:test';

import type { Credentials } from '@rocket.chat/api-client';
import type { IRoom, IUser } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import type { Response } from 'supertest';

import { api, request, credentials } from './api-data';
import { imgURL, soundURL } from './interactions';
import { updateSetting } from './permissions.helper';
import { addUserToRoom, createRoom, deleteRoom } from './rooms.helper';
import { password } from './user';
import type { TestUser } from './users.helper';
import { createUser, deleteUser, login } from './users.helper';

export async function testFileUploads(
	filesEndpoint: 'channels.files' | 'groups.files' | 'im.files',
	roomType: 'c' | 'd' | 'p',
	invalidRoomError = 'error-room-not-found',
) {
	let testRoom: IRoom;
	const propertyMap = {
		c: 'channel',
		p: 'group',
		d: 'room',
	};
	let user: any;

	before(async () => {
		await Promise.all([updateSetting('Message_KeepHistory', true)]);
		user = await createUser();

		testRoom = (
			await createRoom({
				type: roomType,
				...(roomType === 'd' ? { username: user.username } : { name: `channel-files-${Date.now()}` }),
			} as any)
		).body[propertyMap[roomType]];
	});

	after(() =>
		Promise.all([deleteRoom({ type: 'c' as const, roomId: testRoom._id }), updateSetting('Message_KeepHistory', false), deleteUser(user)]),
	);

	it('should fail if invalid channel', (_t, done) => {
		void request
			.get(api(filesEndpoint))
			.set(credentials)
			.query({
				roomId: 'invalid',
			})
			.expect('Content-Type', 'application/json')
			.expect(400)
			.expect((res: Response) => {
				expect(res.body).to.have.property('success', false);
				expect(res.body).to.have.property('errorType', invalidRoomError);
			})
			.end(done);
	});

	it('should succeed when searching by roomId', (_t, done) => {
		void request
			.get(api(filesEndpoint))
			.set(credentials)
			.query({
				roomId: testRoom._id,
			})
			.expect('Content-Type', 'application/json')
			.expect(200)
			.expect((res: Response) => {
				expect(res.body).to.have.property('success', true);
				expect(res.body).to.have.property('files').and.to.be.an('array');
			})
			.end(done);
	});

	it('should succeed when searching by roomId even requested with count and offset params', (_t, done) => {
		void request
			.get(api(filesEndpoint))
			.set(credentials)
			.query({
				roomId: testRoom._id,
				count: 5,
				offset: 0,
			})
			.expect('Content-Type', 'application/json')
			.expect(200)
			.expect((res: Response) => {
				expect(res.body).to.have.property('success', true);
				expect(res.body).to.have.property('files').and.to.be.an('array');
			})
			.end(done);
	});

	it('should succeed when searching by roomName', (t, done) => {
		if (!testRoom.name) {
			t.skip();
			return done();
		}
		void request
			.get(api(filesEndpoint))
			.set(credentials)
			.query({
				roomName: testRoom.name,
			})
			.expect('Content-Type', 'application/json')
			.expect(200)
			.expect((res: Response) => {
				expect(res.body).to.have.property('success', true);
				expect(res.body).to.have.property('files').and.to.be.an('array');
			})
			.end(done);
	});

	it('should succeed when searching by roomName even requested with count and offset params', (t, done) => {
		if (!testRoom.name) {
			t.skip();
			return done();
		}
		void request
			.get(api(filesEndpoint))
			.set(credentials)
			.query({
				roomName: testRoom.name,
				count: 5,
				offset: 0,
			})
			.expect('Content-Type', 'application/json')
			.expect(200)
			.expect((res: Response) => {
				expect(res.body).to.have.property('success', true);
				expect(res.body).to.have.property('files').and.to.be.an('array');
			})
			.end(done);
	});

	let fileId: string;
	it('should not return thumbnails', async () => {
		await request
			.post(api(`rooms.media/${testRoom._id}`))
			.set(credentials)
			.attach('file', imgURL)
			.expect('Content-Type', 'application/json')
			.expect(200)
			.expect((res: Response) => {
				expect(res.body).to.have.property('success', true);
				fileId = res.body.file._id;
			});

		await request
			.post(api(`rooms.mediaConfirm/${testRoom._id}/${fileId}`))
			.set(credentials)
			.expect('Content-Type', 'application/json')
			.expect(200);

		await request
			.get(api(filesEndpoint))
			.set(credentials)
			.query({
				roomId: testRoom._id,
			})
			.expect('Content-Type', 'application/json')
			.expect(200)
			.expect((res: Response) => {
				expect(res.body).to.have.property('success', true);
				expect(res.body).to.have.property('files').and.to.be.an('array').with.lengthOf(1);

				const { files } = res.body;

				files.forEach((file: unknown) => {
					expect(file).to.not.have.property('originalFileId');
				});
			});
	});

	it('should not return hidden files', async () => {
		let msgId;

		await request
			.post(api(`rooms.media/${testRoom._id}`))
			.set(credentials)
			.attach('file', imgURL)
			.expect('Content-Type', 'application/json')
			.expect(200)
			.expect((res: Response) => {
				expect(res.body).to.have.property('success', true);
				fileId = res.body.file._id;
			});
		await request
			.post(api(`rooms.mediaConfirm/${testRoom._id}/${fileId}`))
			.set(credentials)
			.expect('Content-Type', 'application/json')
			.expect(200)
			.expect((res: Response) => {
				expect(res.body).to.have.property('success', true);
				msgId = res.body.message._id;
			});

		await request
			.post(api('chat.delete'))
			.set(credentials)
			.send({
				roomId: testRoom._id,
				msgId,
			})
			.expect('Content-Type', 'application/json')
			.expect(200);

		await request
			.get(api(filesEndpoint))
			.set(credentials)
			.query({
				roomId: testRoom._id,
			})
			.expect('Content-Type', 'application/json')
			.expect(200)
			.expect((res: Response) => {
				expect(res.body).to.have.property('success', true);
				expect(res.body).to.have.property('files').and.to.be.an('array').with.lengthOf(1);

				const { files } = res.body;
				files.forEach((file: unknown) => {
					expect(file).to.have.property('_id').to.not.be.equal(fileId);
				});
			});
	});

	it('should properly filter files by name or typeGroup', async () => {
		const fileOneName = 'image-zyxwv.png';
		const fileTwoName = 'sound-abcde.png';
		const fileIdsToConfirm: string[] = [];

		// Post 2 files, one image and one audio
		await Promise.all([
			request
				.post(api(`rooms.media/${testRoom._id}`))
				.set(credentials)
				.attach('file', imgURL, { filename: fileOneName })
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(typeof res.body?.file?._id).to.equal('string');
					fileIdsToConfirm.push(res.body.file._id);
				}),
			request
				.post(api(`rooms.media/${testRoom._id}`))
				.set(credentials)
				.attach('file', soundURL, { filename: fileTwoName })
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(typeof res.body?.file?._id).to.equal('string');
					fileIdsToConfirm.push(res.body.file._id);
				}),
		]);

		// Confirm the files
		await Promise.all(
			fileIdsToConfirm.map((fileId) =>
				request
					.post(api(`rooms.mediaConfirm/${testRoom._id}/${fileId}`))
					.set(credentials)
					.expect('Content-Type', 'application/json')
					.expect(200),
			),
		);

		// test filtering by name
		const nameFilterTest = request
			.get(api(filesEndpoint))
			.set(credentials)
			.query({
				roomId: testRoom._id,
				name: fileOneName,
			})
			.expect('Content-Type', 'application/json')
			.expect(200)
			.expect((res: Response) => {
				expect(res.body).to.have.property('success', true);
				expect(res.body).to.have.property('files').and.to.be.an('array').with.lengthOf(1);

				const { files } = res.body;

				expect(files[0].name).to.equal(fileOneName);
			});

		// test filtering by typeGroup
		const typeGroupFilterTest = request
			.get(api(filesEndpoint))
			.set(credentials)
			.query({
				roomId: testRoom._id,
				typeGroup: 'audio',
			})
			.expect('Content-Type', 'application/json')
			.expect(200)
			.expect((res: Response) => {
				expect(res.body).to.have.property('success', true);
				expect(res.body).to.have.property('files').and.to.be.an('array').with.lengthOf(1);

				const { files } = res.body;

				expect(files[0].name).to.equal(fileTwoName);
			});

		await Promise.all([nameFilterTest, typeGroupFilterTest]);
	});

	it('should treat regex characters in the name filter literally', async () => {
		const literalDotName = 'report.v1.png';
		const regexWildcardName = 'reportXv1.png';
		const parenName = 'shot (1).png';
		const fileIdsToConfirm: string[] = [];

		await Promise.all(
			[literalDotName, regexWildcardName, parenName].map((filename) =>
				request
					.post(api(`rooms.media/${testRoom._id}`))
					.set(credentials)
					.attach('file', imgURL, { filename })
					.expect('Content-Type', 'application/json')
					.expect(200)
					.expect((res: Response) => {
						expect(res.body).to.have.property('success', true);
						fileIdsToConfirm.push(res.body.file._id);
					}),
			),
		);

		await Promise.all(
			fileIdsToConfirm.map((fileId) =>
				request
					.post(api(`rooms.mediaConfirm/${testRoom._id}/${fileId}`))
					.set(credentials)
					.expect('Content-Type', 'application/json')
					.expect(200),
			),
		);

		// A dot must match a literal dot, not any character, so the wildcard-shaped name is not returned
		const literalDotFilter = request
			.get(api(filesEndpoint))
			.set(credentials)
			.query({
				roomId: testRoom._id,
				name: 'report.v1',
			})
			.expect('Content-Type', 'application/json')
			.expect(200)
			.expect((res: Response) => {
				expect(res.body).to.have.property('success', true);
				expect(res.body).to.have.property('files').and.to.be.an('array').with.lengthOf(1);
				expect(res.body.files[0].name).to.equal(literalDotName);
			});

		// An unbalanced parenthesis would be an invalid regex if not escaped, so the request must still succeed
		const unbalancedParenFilter = request
			.get(api(filesEndpoint))
			.set(credentials)
			.query({
				roomId: testRoom._id,
				name: '(',
			})
			.expect('Content-Type', 'application/json')
			.expect(200)
			.expect((res: Response) => {
				expect(res.body).to.have.property('success', true);
				expect(res.body).to.have.property('files').and.to.be.an('array');
				const names = res.body.files.map((file: { name: string }) => file.name);
				expect(names).to.include(parenName);
			});

		await Promise.all([literalDotFilter, unbalancedParenFilter]);
	});

	describe('with another user', () => {
		let anotherUserCreds: Credentials;
		let anotherUser: TestUser<IUser>;
		let extraRoom: IRoom;

		before(async () => {
			anotherUser = await createUser();
			anotherUserCreds = await login(anotherUser.username, password);

			extraRoom = (
				await createRoom({
					type: roomType,
					...(roomType === 'd' ? { username: user.username } : { name: `channel-files-${Date.now()}` }),
					credentials: anotherUserCreds,
				} as any)
			).body[propertyMap[roomType]];

			if (roomType === 'p') {
				await addUserToRoom({
					rid: testRoom._id,
					usernames: [anotherUser.username],
					type: 'p',
				});
			}
		});

		after(async () => {
			await deleteRoom({ type: roomType, roomId: extraRoom._id });
			await deleteUser(anotherUser, { confirmRelinquish: true });
		});

		it('should not allow to confirm a file from another user', { skip: roomType === 'd' }, async () => {
			let fileId: string | undefined;
			await request
				.post(api(`rooms.media/${testRoom._id}`))
				.set(anotherUserCreds)
				.attach('file', imgURL)
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					fileId = res.body.file._id;
				});

			if (!fileId) {
				throw new Error('rooms.media did not return a file id');
			}

			await request
				.post(api(`rooms.mediaConfirm/${testRoom._id}/${fileId}`))
				.set(credentials)
				.expect('Content-Type', 'application/json')
				.expect(400);
		});

		it('should not allow to confirm a file that was not uploaded to the same room', async () => {
			let fileId: string | undefined;

			await request
				.post(api(`rooms.media/${extraRoom._id}`))
				.set(anotherUserCreds)
				.attach('file', imgURL)
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					fileId = res.body.file._id;
				});

			if (!fileId) {
				throw new Error('rooms.media did not return a file id');
			}

			await request
				.post(api(`rooms.mediaConfirm/${testRoom._id}/${fileId}`))
				.set(credentials)
				.expect('Content-Type', 'application/json')
				.expect(400);
		});
	});
}
