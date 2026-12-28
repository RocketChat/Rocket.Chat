import { after, before, beforeEach, describe, it, mock } from 'node:test';

import * as apps from '@rocket.chat/apps';
import * as coreServices from '@rocket.chat/core-services';
import type { IMessage } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeRoom, createFakeUser } from '../../../tests/mocks/data';

const { AppEvents } = apps;

const triggerEvent = sinon.stub();
const beforeSave = sinon.stub();
const hasPermissionAsync = sinon.stub();
const afterSaveMessage = sinon.stub();
const notifyOnRoomChangedById = sinon.stub();

const findOneById = sinon.stub();
const insertOne = sinon.stub();
const updateOne = sinon.stub();

const stubs = [triggerEvent, beforeSave, hasPermissionAsync, afterSaveMessage, notifyOnRoomChangedById, findOneById, insertOne, updateOne];

const user = createFakeUser();
const room = createFakeRoom();

let sendMessage: typeof import('./sendMessage').sendMessage;

const expectNothingSaved = () => {
	sinon.assert.notCalled(insertOne);
	sinon.assert.notCalled(updateOne);
};

const expectNobodyNotified = () => {
	sinon.assert.neverCalledWith(triggerEvent, AppEvents.IPostMessageSent);
	sinon.assert.notCalled(afterSaveMessage);
	sinon.assert.notCalled(notifyOnRoomChangedById);
};

describe('sendMessage', () => {
	before(async () => {
		mock.module('@rocket.chat/apps', { exports: { ...apps, Apps: { self: { isLoaded: () => true, triggerEvent } } } });
		mock.module('@rocket.chat/core-services', { exports: { ...coreServices, Message: { beforeSave } } });
		mock.module('../../hooks/messages/afterSaveMessage', { exports: { afterSaveMessage } });
		mock.module('../../settings', { exports: { settings: { get: () => undefined } } });
		mock.module('../authorization/hasPermission', { exports: { hasPermissionAsync } });
		mock.module('../media/file-upload', { exports: { FileUpload: { getPath: () => '/file-upload/' } } });
		mock.module('../notifyListener', { exports: { notifyOnRoomChangedById } });
		mockModel('Messages', { findOneById, insertOne, updateOne });

		({ sendMessage } = await import('./sendMessage'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		stubs.forEach((stub) => stub.reset());

		triggerEvent.withArgs(AppEvents.IPreMessageSentExtend).callsFake(async (_event, message) => ({ ...message }));
		triggerEvent.withArgs(AppEvents.IPreMessageSentModify).callsFake(async (_event, message) => ({ ...message }));

		beforeSave.callsFake(async ({ message }) => message);
		insertOne.callsFake(async (message: IMessage) => ({ insertedId: message._id ?? 'generated-id' }));
	});

	describe('when an app changes the message', () => {
		it('should save and announce the message with the changes of every app hook', async () => {
			const attachments = [{ title: 'Ticket', title_link: 'https://example.com/ticket/1' }];
			triggerEvent.withArgs(AppEvents.IPreMessageSentExtend).callsFake(async (_event, message) => ({ ...message, attachments }));
			triggerEvent
				.withArgs(AppEvents.IPreMessageSentModify)
				.callsFake(async (_event, message) => ({ ...message, msg: `${message.msg} (edited by app)` }));

			const options = { skipNotifications: true };
			const sent = await sendMessage(user, { msg: 'hello' }, room, options);

			const expected = { msg: 'hello (edited by app)', attachments, rid: room._id };
			sinon.assert.calledOnceWithMatch(insertOne, expected);
			expect(sent).to.deep.include({ ...expected, _id: 'generated-id' });
			sinon.assert.calledWith(triggerEvent, AppEvents.IPostMessageSent, sent);
			sinon.assert.calledOnceWithExactly(afterSaveMessage, sent, room, user, { options });
			sinon.assert.calledOnceWithExactly(notifyOnRoomChangedById, room._id);
		});

		it('should reject a script link added by the app', async () => {
			triggerEvent.withArgs(AppEvents.IPreMessageSentModify).callsFake(async (_event, message) => ({
				...message,
				attachments: [{ title: 'Ticket', title_link: 'javascript:alert(1)' }],
			}));

			await expect(sendMessage(user, { msg: 'hello' }, room)).to.be.rejectedWith('Invalid href value provided');

			expectNothingSaved();
			expectNobodyNotified();
		});

		it('should reject an alias added by the app when the sender may not impersonate', async () => {
			triggerEvent.withArgs(AppEvents.IPreMessageSentModify).callsFake(async (_event, message) => ({ ...message, alias: 'The CEO' }));

			await expect(sendMessage(user, { msg: 'hello' }, room)).to.be.rejectedWith('Not enough permission');

			sinon.assert.calledOnceWithExactly(hasPermissionAsync, user._id, 'message-impersonate', room._id);
			expectNothingSaved();
			expectNobodyNotified();
		});
	});

	[{ upsert: false }, { upsert: true }].forEach((options) => {
		describe(`when the save is cancelled with upsert ${options.upsert ? 'enabled' : 'disabled'}`, () => {
			it('should not save or announce a message an app prevents', async () => {
				triggerEvent.withArgs(AppEvents.IPreMessageSentPrevent).resolves(true);

				const sent = await sendMessage(user, { _id: 'message-id', msg: 'hello' }, room, options);

				expect(sent).to.equal(undefined);
				expectNothingSaved();
				expectNobodyNotified();
			});

			it('should not save or announce a message that Message.beforeSave drops', async () => {
				beforeSave.resolves(undefined);

				const sent = await sendMessage(user, { _id: 'message-id', msg: 'hello' }, room, options);

				expect(sent).to.equal(undefined);
				expectNothingSaved();
				expectNobodyNotified();
			});
		});
	});

	it('should not save or announce a message again when its id already exists', async () => {
		findOneById.withArgs('message-id').resolves({ _id: 'message-id' });

		const sent = await sendMessage(user, { _id: 'message-id', msg: 'hello' }, room);

		expect(sent).to.equal(undefined);
		expectNothingSaved();
		expectNobodyNotified();
	});
});
