import { rejects } from 'node:assert/strict';
import { before, describe, it, mock } from 'node:test';

import type { IAppServerOrchestrator } from '@rocket.chat/apps';
import type { IMessage } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';

import {
	appMessageMock,
	appMessageInvalidRoomMock,
	appPartialMessageMock,
} from '../../../../tests/mocks/server/modules/apps/messages.data';
import { MessagesMock } from '../../../../tests/mocks/server/modules/apps/models/Messages.mock';
import { RoomsMock } from '../../../../tests/mocks/server/modules/apps/models/Rooms.mock';
import { UsersMock } from '../../../../tests/mocks/server/modules/apps/models/Users.mock';
import { AppServerOrchestratorMock } from '../../../../tests/mocks/server/modules/apps/orchestrator.mock';

let AppMessagesConverter: typeof import('./messages').AppMessagesConverter;

before(async () => {
	mock.module('@rocket.chat/random', {
		exports: {
			Random: {
				id: () => 1,
			},
		},
	});
	mock.module('@rocket.chat/core-typings', {
		exports: {
			isMessageFromVisitor: (message: IMessage) => 'token' in message,
		},
	});
	({ AppMessagesConverter } = await import('./messages'));
});

describe('The AppMessagesConverter instance', () => {
	let messagesConverter: InstanceType<typeof AppMessagesConverter>;
	let messagesMock: MessagesMock;

	before(() => {
		mockModel('Rooms', new RoomsMock());
		mockModel('Users', new UsersMock());

		const orchestrator = new AppServerOrchestratorMock({
			users: {
				convertById: (id: keyof typeof UsersMock.convertedData) => UsersMock.convertedData[id],
				convertToApp: (user: { _id: string; username: string; name?: string }) => ({
					id: user._id,
					username: user.username,
					name: user.name,
				}),
			},
			rooms: { convertById: async (id: keyof typeof RoomsMock.convertedData) => RoomsMock.convertedData[id] },
		});

		messagesConverter = new AppMessagesConverter(orchestrator as unknown as IAppServerOrchestrator);
		messagesMock = new MessagesMock();
	});

	const createdAt = new Date('2019-03-30T01:22:08.389Z');
	const updatedAt = new Date('2019-03-30T01:22:08.412Z');

	describe('when converting a message from Rocket.Chat to the Engine schema', () => {
		it('should return `undefined` when `msgObj` is falsy', async () => {
			const appMessage = await messagesConverter.convertMessage(undefined);

			expect(appMessage).to.be.undefined;
		});

		it('should return a proper schema', async () => {
			const appMessage = await messagesConverter.convertMessage(messagesMock.findOneById('SimpleMessageMock'));

			expect(appMessage).to.have.property('id', 'SimpleMessageMock');
			expect(appMessage).to.have.property('createdAt').which.equalTime(createdAt);
			expect(appMessage).to.have.property('updatedAt').which.equalTime(updatedAt);
			expect(appMessage).to.have.property('groupable', false);
			expect(appMessage).to.have.property('sender').which.includes({ id: 'rocket.cat' });
			expect(appMessage).to.have.property('room').which.includes({ id: 'GENERAL' });

			expect(appMessage).not.to.have.property('editor');
			expect(appMessage).not.to.have.property('attachments');
			expect(appMessage).not.to.have.property('reactions');
			expect(appMessage).not.to.have.property('avatarUrl');
			expect(appMessage).not.to.have.property('alias');
			expect(appMessage).not.to.have.property('customFields');
			expect(appMessage).not.to.have.property('emoji');
		});

		it('should not mutate the original message object', async () => {
			const rocketchatMessageMock = messagesMock.findOneById('SimpleMessageMock');

			await messagesConverter.convertMessage(rocketchatMessageMock);

			expect(rocketchatMessageMock).to.deep.equal({
				_id: 'SimpleMessageMock',
				t: 'uj',
				rid: 'GENERAL',
				ts: new Date('2019-03-30T01:22:08.389Z'),
				msg: 'rocket.cat',
				u: {
					_id: 'rocket.cat',
					username: 'rocket.cat',
				},
				groupable: false,
				_updatedAt: new Date('2019-03-30T01:22:08.412Z'),
			});
		});

		it("should return basic sender info when it's not a Rocket.Chat user (e.g. Livechat Guest)", async () => {
			const appMessage = await messagesConverter.convertMessage(messagesMock.findOneById('LivechatGuestMessageMock'));

			expect(appMessage).to.have.property('sender').which.includes({
				id: 'guest1234',
				username: 'guest1234',
				name: 'Livechat Guest',
			});
		});
	});

	describe('when converting a message from the Engine schema back to Rocket.Chat', () => {
		it('should return `undefined` when `message` is falsy', async () => {
			const rocketchatMessage = await messagesConverter.convertAppMessage(undefined);

			expect(rocketchatMessage).to.be.undefined;
		});

		it('should return a proper schema', async () => {
			const rocketchatMessage = await messagesConverter.convertAppMessage(appMessageMock);

			expect(rocketchatMessage).to.have.property('_id', 'appMessageMock');
			expect(rocketchatMessage).to.have.property('rid', 'GENERAL');
			expect(rocketchatMessage).to.have.property('groupable', false);
			expect(rocketchatMessage).to.have.property('ts').which.equalTime(createdAt);
			expect(rocketchatMessage).to.have.property('_updatedAt').which.equalTime(updatedAt);
			expect(rocketchatMessage).to.have.property('u').which.includes({
				_id: 'rocket.cat',
				username: 'rocket.cat',
				name: 'Rocket.Cat',
			});
		});

		it('should return a proper schema when receiving a partial object', async () => {
			// @ts-expect-error Partial updates intentionally omit the required room and sender.
			const rocketchatMessage = await messagesConverter.convertAppMessage(appPartialMessageMock, true);

			expect(rocketchatMessage).to.have.property('_id', 'appPartialMessageMock');
			expect(rocketchatMessage).to.have.property('groupable', false);
			expect(rocketchatMessage).to.have.property('emoji', ':smirk:');
			expect(rocketchatMessage).to.have.property('alias', 'rocket.feline');

			expect(rocketchatMessage).to.not.have.property('ts');
			expect(rocketchatMessage).to.not.have.property('u');
			expect(rocketchatMessage).to.not.have.property('rid');
			expect(rocketchatMessage).to.not.have.property('_updatedAt');
		});

		it('should merge `_unmappedProperties_` into the returned message', async () => {
			const rocketchatMessage = await messagesConverter.convertAppMessage(appMessageMock);

			expect(rocketchatMessage).not.to.have.property('_unmappedProperties_');
			expect(rocketchatMessage).to.have.property('t', 'uj');
		});

		it('should not merge `_unmappedProperties_` into the returned message when receiving a partial object', async () => {
			const invalidPartialMessage = { ...appPartialMessageMock, _unmappedProperties_: { t: 'uj' } };

			// @ts-expect-error Partial updates intentionally omit the required room and sender.
			const rocketchatMessage = await messagesConverter.convertAppMessage(invalidPartialMessage, true);

			expect(rocketchatMessage).to.not.have.property('_unmappedProperties_');
			expect(rocketchatMessage).to.not.have.property('t');
		});

		it('should throw if message has an invalid room', async () => {
			await rejects(messagesConverter.convertAppMessage(appMessageInvalidRoomMock), { message: 'Invalid room provided on the message.' });
		});
	});
});
