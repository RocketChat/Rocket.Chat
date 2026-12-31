import * as assert from 'node:assert';
import { after, beforeEach, describe, it, mock } from 'node:test';

import type { IVisitor } from '@rocket.chat/apps-engine/definition/livechat';
import type { IRoom } from '@rocket.chat/apps-engine/definition/rooms';
import { RoomType } from '@rocket.chat/apps-engine/definition/rooms';
import type { IUploadDescriptor } from '@rocket.chat/apps-engine/definition/uploads/IUploadDescriptor';
import type { IUser } from '@rocket.chat/apps-engine/definition/users';

import { AppObjectRegistry } from '../../../AppObjectRegistry';
import { ModifyCreator } from '../modify/ModifyCreator';

describe('ModifyCreator', () => {
	const senderFn = (r: any) =>
		Promise.resolve({
			id: Math.random().toString(36).substring(2),
			jsonrpc: '2.0' as const,
			result: r,
			serialize() {
				return JSON.stringify(this);
			},
		});

	beforeEach(() => {
		AppObjectRegistry.clear();
		AppObjectRegistry.set('id', 'deno-test');
	});

	after(() => {
		AppObjectRegistry.clear();
	});

	it('sends the correct payload in the request to create a message', async () => {
		const spying = mock.fn(senderFn);
		const modifyCreator = new ModifyCreator(spying);
		const messageBuilder = modifyCreator.startMessage();

		// Importing types from the Apps-Engine is problematic, so we'll go with `any` here
		messageBuilder
			.setRoom({ id: '123' } as IRoom)
			.setSender({ id: '456' } as IUser)
			.setText('Hello World')
			.setUsernameAlias('alias')
			.setAvatarUrl('https://avatars.com/123');

		// We can't get a legitimate return value here, so we ignore it
		// but we need to know that the request sent was well formed
		await modifyCreator.finish(messageBuilder);

		assert.deepStrictEqual(spying.mock.calls[0].arguments, [
			{
				method: 'bridges:getMessageBridge:doCreate',
				params: [
					{
						room: { id: '123' },
						sender: { id: '456' },
						text: 'Hello World',
						alias: 'alias',
						avatarUrl: 'https://avatars.com/123',
					},
					'APP_ID',
				],
			},
		]);
	});

	it('sends the correct payload in the request to upload a buffer (defaults user to the app user, then creates the upload)', async () => {
		// Resolve the app-user lookup to a real user so we can assert it is propagated as the uploader.
		const appUserSender = (req: any) => senderFn(req.method === 'bridges:getUserBridge:doGetAppUser' ? { id: 'app-user' } : req);
		const spying = mock.fn(appUserSender);
		const modifyCreator = new ModifyCreator(spying);
		const buffer = Buffer.from([1, 2, 3, 4]);

		await modifyCreator.getUploadCreator().uploadBuffer(buffer, { filename: 'testfile', room: { id: 'r1' } } as IUploadDescriptor);

		// No `user`/`visitorToken` on the descriptor, so the app user is fetched first...
		assert.deepStrictEqual(spying.mock.calls[0].arguments, [{ method: 'bridges:getUserBridge:doGetAppUser', params: ['APP_ID'] }]);
		// ...then the upload is created with the derived details, carrying the fetched app user's id.
		const [createCall] = spying.mock.calls[1].arguments as any[];
		assert.strictEqual(createCall.method, 'bridges:getUploadBridge:doCreateUpload');
		assert.deepStrictEqual(createCall.params[0], {
			name: 'testfile',
			size: 4,
			rid: 'r1',
			userId: 'app-user',
			visitorToken: undefined,
		});
		assert.deepStrictEqual(createCall.params[1], buffer);
		assert.strictEqual(createCall.params[2], 'APP_ID');
	});

	it('sends the correct payload in the request to create a visitor', async () => {
		const spying = mock.fn(senderFn);
		const modifyCreator = new ModifyCreator(spying);

		await modifyCreator.getLivechatCreator().createVisitor({
			token: 'random token',
			username: 'random username for visitor',
			name: 'Random Visitor',
		});

		assert.deepStrictEqual(spying.mock.calls[0].arguments, [
			{
				method: 'bridges:getLivechatBridge:doCreateVisitor',
				params: [
					{
						token: 'random token',
						username: 'random username for visitor',
						name: 'Random Visitor',
					},
					'APP_ID',
				],
			},
		]);
	});

	// This test is important because if we return a promise we break API compatibility
	it('does not return a promise for calls of the createToken() method of the LivechatCreator', () => {
		const modifyCreator = new ModifyCreator(senderFn);

		const result = modifyCreator.getLivechatCreator().createToken();

		assert.ok(!((result as any) instanceof Promise));
		assert.ok(typeof result === 'string', `Expected "${result}" to be of type "string", but got "${typeof result}"`);
	});

	it('throws an error when a proxy method of getLivechatCreator fails', async () => {
		const failingSenderFn = () => Promise.reject(new Error('Test error'));
		const modifyCreator = new ModifyCreator(failingSenderFn);
		const livechatCreator = modifyCreator.getLivechatCreator();

		await assert.rejects(
			() =>
				livechatCreator.createAndReturnVisitor({
					token: 'visitor-token',
					username: 'visitor-username',
					name: 'Visitor Name',
				}),
			{ message: 'Test error' },
		);
	});

	it('throws an instance of Error when getLivechatCreator fails with a specific error object', async () => {
		const failingSenderFn = () => Promise.reject({ error: { message: 'Livechat method error' } });
		const modifyCreator = new ModifyCreator(failingSenderFn);
		const livechatCreator = modifyCreator.getLivechatCreator();

		await assert.rejects(
			() =>
				livechatCreator.createVisitor({
					token: 'visitor-token',
					username: 'visitor-username',
					name: 'Visitor Name',
				}),
			{ message: 'Livechat method error' },
		);
	});

	it('throws a default Error when getLivechatCreator fails with an unknown error object', async () => {
		const failingSenderFn = () => Promise.reject({ error: {} });
		const modifyCreator = new ModifyCreator(failingSenderFn);
		const livechatCreator = modifyCreator.getLivechatCreator();

		await assert.rejects(
			() =>
				livechatCreator.createVisitor({
					token: 'visitor-token',
					username: 'visitor-username',
					name: 'Visitor Name',
				}),
			{ message: 'An unknown error occurred' },
		);
	});

	it('throws an error when a proxy method of getUploadCreator fails', async () => {
		const failingSenderFn = () => Promise.reject(new Error('Upload error'));
		const modifyCreator = new ModifyCreator(failingSenderFn);
		const uploadCreator = modifyCreator.getUploadCreator();

		await assert.rejects(
			() => uploadCreator.uploadBuffer(Buffer.from([1, 2, 3, 4]), { filename: 'testfile-reject' } as IUploadDescriptor),
			{
				message: 'Upload error',
			},
		);
	});

	it('throws an instance of Error when getUploadCreator fails with a specific error object', async () => {
		const failingSenderFn = () => Promise.reject({ error: { message: 'Upload method error' } });
		const modifyCreator = new ModifyCreator(failingSenderFn);
		const uploadCreator = modifyCreator.getUploadCreator();

		await assert.rejects(
			() => uploadCreator.uploadBuffer(Buffer.from([1, 2, 3, 4]), { filename: 'testfile-reject' } as IUploadDescriptor),
			{
				message: 'Upload method error',
			},
		);
	});

	it('throws a default Error when getUploadCreator fails with an unknown error object', async () => {
		const failingSenderFn = () => Promise.reject({ error: {} });
		const modifyCreator = new ModifyCreator(failingSenderFn);
		const uploadCreator = modifyCreator.getUploadCreator();

		await assert.rejects(
			() => uploadCreator.uploadBuffer(Buffer.from([1, 2, 3, 4]), { filename: 'testfile-reject' } as IUploadDescriptor),
			{
				message: 'An unknown error occurred',
			},
		);
	});

	it('throws an error when a proxy method of getEmailCreator fails', async () => {
		const failingSenderFn = () => Promise.reject(new Error('Email error'));
		const modifyCreator = new ModifyCreator(failingSenderFn);
		const emailCreator = modifyCreator.getEmailCreator();

		await assert.rejects(
			() =>
				emailCreator.send({
					to: 'test@example.com',
					from: 'sender@example.com',
					subject: 'Test Email',
					text: 'This is a test email.',
				}),
			{ message: 'Email error' },
		);
	});

	it('throws an instance of Error when getEmailCreator fails with a specific error object', async () => {
		const failingSenderFn = () => Promise.reject({ error: { message: 'Email method error' } });
		const modifyCreator = new ModifyCreator(failingSenderFn);
		const emailCreator = modifyCreator.getEmailCreator();

		await assert.rejects(
			() =>
				emailCreator.send({
					to: 'test@example.com',
					from: 'sender@example.com',
					subject: 'Test Email',
					text: 'This is a test email.',
				}),
			{ message: 'Email method error' },
		);
	});

	it('throws a default Error when getEmailCreator fails with an unknown error object', async () => {
		const failingSenderFn = () => Promise.reject({ error: {} });
		const modifyCreator = new ModifyCreator(failingSenderFn);
		const emailCreator = modifyCreator.getEmailCreator();

		await assert.rejects(
			() =>
				emailCreator.send({
					to: 'test@example.com',
					from: 'sender@example.com',
					subject: 'Test Email',
					text: 'This is a test email.',
				}),
			{ message: 'An unknown error occurred' },
		);
	});

	it('throws an error when a proxy method of getContactCreator fails', async () => {
		const failingSenderFn = () => Promise.reject(new Error('Contact creation error'));
		const modifyCreator = new ModifyCreator(failingSenderFn);
		const contactCreator = modifyCreator.getContactCreator();

		await assert.rejects(() => contactCreator.addContactEmail('test-contact-id', 'test@example.com'), {
			message: 'Contact creation error',
		});
	});

	it('throws an instance of Error when getContactCreator fails with a specific error object', async () => {
		const failingSenderFn = () => Promise.reject({ error: { message: 'Contact creation error' } });
		const modifyCreator = new ModifyCreator(failingSenderFn);
		const contactCreator = modifyCreator.getContactCreator();

		await assert.rejects(() => contactCreator.addContactEmail('test-contact-id', 'test@example.com'), {
			message: 'Contact creation error',
		});
	});

	it('throws a default Error when getContactCreator fails with an unknown error object', async () => {
		const failingSenderFn = () => Promise.reject({ error: {} });
		const modifyCreator = new ModifyCreator(failingSenderFn);
		const contactCreator = modifyCreator.getContactCreator();

		await assert.rejects(() => contactCreator.addContactEmail('test-contact-id', 'test@example.com'), {
			message: 'An unknown error occurred',
		});
	});

	describe('finishing a creation the host did not perform', () => {
		// A host method that returns nothing yields a response with no `result`, which the type of the test sender cannot express.
		const respondWith = (result: unknown) => (req: any) =>
			senderFn(req.method.endsWith('doGetAppUser') ? { id: 'app-user' } : (result as any));

		const buildMessage = (modifyCreator: ModifyCreator) =>
			modifyCreator
				.startMessage()
				.setRoom({ id: '123' } as IRoom)
				.setSender({ id: '456' } as IUser)
				.setText('Hello World');

		it('returns the id the host answers with for a message', async () => {
			const modifyCreator = new ModifyCreator(respondWith('created-id'));

			assert.strictEqual(await modifyCreator.finish(buildMessage(modifyCreator)), 'created-id');
		});

		for (const [label, result] of [
			['null', null],
			['no result', undefined],
			['an empty string', ''],
		] as const) {
			it(`throws instead of returning a made-up id when the host answers a message with ${label}`, async () => {
				const modifyCreator = new ModifyCreator(respondWith(result));

				await assert.rejects(() => modifyCreator.finish(buildMessage(modifyCreator)), {
					message: 'Failed to create the message: the host returned no id',
				});
			});
		}

		it('throws when the host answers a livechat message sent by an agent with no id', async () => {
			const modifyCreator = new ModifyCreator(respondWith(null));
			const builder = modifyCreator
				.startLivechatMessage()
				.setRoom({ id: '123' } as IRoom)
				.setSender({ id: '456' } as IUser)
				.setText('Hello World');

			await assert.rejects(() => modifyCreator.finish(builder), {
				message: 'Failed to create the message: the host returned no id',
			});
		});

		it('throws when the host answers a livechat message sent by a visitor with no id', async () => {
			const modifyCreator = new ModifyCreator(respondWith(null));
			const builder = modifyCreator
				.startLivechatMessage()
				.setRoom({ id: '123', type: RoomType.LIVE_CHAT } as IRoom)
				.setVisitor({ token: 'visitor-token' } as IVisitor)
				.setText('Hello World');

			await assert.rejects(() => modifyCreator.finish(builder), {
				message: 'Failed to create the livechat message: the host returned no id',
			});
		});

		it('throws when the host answers a room with no id', async () => {
			const modifyCreator = new ModifyCreator(respondWith(null));
			const builder = modifyCreator
				.startRoom()
				.setType(RoomType.CHANNEL)
				.setCreator({ id: '456' } as IUser)
				.setSlugifiedName('general')
				.setDisplayName('General');

			await assert.rejects(() => modifyCreator.finish(builder), {
				message: 'Failed to create the room: the host returned no id',
			});
		});

		it('throws when the host answers a discussion with no id', async () => {
			const modifyCreator = new ModifyCreator(respondWith(null));
			const builder = modifyCreator
				.startDiscussion()
				.setParentRoom({ id: '123' } as IRoom)
				.setCreator({ id: '456' } as IUser)
				.setSlugifiedName('discussion')
				.setDisplayName('Discussion');

			await assert.rejects(() => modifyCreator.finish(builder), {
				message: 'Failed to create the discussion: the host returned no id',
			});
		});

		it('throws when the host answers a video conference with no id', async () => {
			const modifyCreator = new ModifyCreator(respondWith(null));
			const builder = modifyCreator.startVideoConference().setRoomId('123').setCreatedBy('456').setProviderName('provider');

			await assert.rejects(() => modifyCreator.finish(builder), {
				message: 'Failed to create the video conference: the host returned no id',
			});
		});

		it('throws when the host answers a user with no id', async () => {
			const modifyCreator = new ModifyCreator(respondWith(null));
			const builder = modifyCreator.startBotUser().setUsername('bot').setDisplayName('Bot');

			await assert.rejects(() => modifyCreator.finish(builder), {
				message: 'Failed to create the user: the host returned no id',
			});
		});
	});
});
