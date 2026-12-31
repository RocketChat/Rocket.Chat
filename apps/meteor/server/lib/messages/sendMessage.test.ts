import { after, before, beforeEach, describe, it, mock } from 'node:test';

import * as apps from '@rocket.chat/apps';
import * as coreServices from '@rocket.chat/core-services';
import type { IMessage } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeRoom, createFakeUser } from '../../../tests/mocks/data';

const { AppEvents } = apps;

const getSetting = sinon.stub();
const isLoaded = sinon.stub();
const triggerEvent = sinon.stub();
const beforeSave = sinon.stub();
const hasPermissionAsync = sinon.stub();
const afterSaveMessage = sinon.stub();
const notifyOnRoomChangedById = sinon.stub();

const findOneById = sinon.stub();
const insertOne = sinon.stub();
const updateOne = sinon.stub();

const resetStubs = () =>
	[
		getSetting,
		isLoaded,
		triggerEvent,
		beforeSave,
		hasPermissionAsync,
		afterSaveMessage,
		notifyOnRoomChangedById,
		findOneById,
		insertOne,
		updateOne,
	].forEach((stub) => stub.reset());

const user = createFakeUser();
const room = createFakeRoom();

/** What the apps bridge answers: a new object that always has an id. */
const answeredByApps = (message: Partial<IMessage>, changes: Partial<IMessage> = {}) => ({
	_id: 'id-from-apps',
	...structuredClone(message),
	...structuredClone(changes),
});

const appModifiesWith = (changes: Partial<IMessage>) =>
	triggerEvent.withArgs(AppEvents.IPreMessageSentModify).callsFake(async (_event, message) => answeredByApps(message, changes));

let prepareMessageObject: typeof import('./sendMessage').prepareMessageObject;
let sendMessage: typeof import('./sendMessage').sendMessage;

/** Copies of the arguments of each write, as they were when it happened. */
let writes: { insertOne: any[][]; updateOne: any[][] };

const expectNothingSaved = () => {
	expect(writes).to.deep.equal({ insertOne: [], updateOne: [] });
};

const expectAnnouncedOnce = (message: unknown, event = AppEvents.IPostMessageSent) => {
	const postEvents = triggerEvent.args.filter(([name]) => name === AppEvents.IPostMessageSent || name === AppEvents.IPostSystemMessageSent);
	expect(postEvents).to.deep.equal([[event, message]]);
	sinon.assert.calledOnceWithMatch(afterSaveMessage, message, room, user);
	sinon.assert.calledOnceWithExactly(notifyOnRoomChangedById, room._id);
};

const expectNotAnnounced = () => {
	sinon.assert.neverCalledWith(triggerEvent, AppEvents.IPostMessageSent);
	sinon.assert.neverCalledWith(triggerEvent, AppEvents.IPostSystemMessageSent);
	sinon.assert.notCalled(afterSaveMessage);
	sinon.assert.notCalled(notifyOnRoomChangedById);
};

describe('sendMessage', () => {
	before(async () => {
		mock.module('@rocket.chat/apps', { exports: { ...apps, Apps: { self: { isLoaded, triggerEvent } } } });
		mock.module('@rocket.chat/core-services', { exports: { ...coreServices, Message: { beforeSave } } });
		mock.module('../../hooks/messages/afterSaveMessage', { exports: { afterSaveMessage } });
		mock.module('../../settings', { exports: { settings: { get: getSetting } } });
		mock.module('../authorization/hasPermission', { exports: { hasPermissionAsync } });
		mock.module('../media/file-upload', { exports: { FileUpload: { getPath: () => '/file-upload/' } } });
		mock.module('../notifyListener', { exports: { notifyOnRoomChangedById } });
		mockModel('Messages', { findOneById, insertOne, updateOne });

		({ prepareMessageObject, sendMessage } = await import('./sendMessage'));
	});

	after(() => {
		resetStubs();
		mock.restoreAll();
	});

	beforeEach(() => {
		resetStubs();
		writes = { insertOne: [], updateOne: [] };

		isLoaded.returns(true);
		triggerEvent.resolves(undefined);
		triggerEvent.withArgs(AppEvents.IPreMessageSentPrevent).resolves(false);
		triggerEvent.withArgs(AppEvents.IPreMessageSentExtend).callsFake(async (_event, message) => answeredByApps(message));
		appModifiesWith({});

		beforeSave.callsFake(async ({ message }) => ({ ...message, mentions: [] }));
		hasPermissionAsync.resolves(false);
		findOneById.resolves(null);
		insertOne.callsFake(async (...args) => {
			writes.insertOne.push(structuredClone(args));
			return { insertedId: args[0]._id ?? 'id-from-insert' };
		});
		updateOne.callsFake(async (...args) => {
			writes.updateOne.push(structuredClone(args));
		});
	});

	describe('when an app changes the message', () => {
		it('should save and announce the message with the changes of every app hook', async () => {
			const attachments = [{ title: 'Ticket', title_link: 'https://example.com/ticket/1' }];
			triggerEvent.withArgs(AppEvents.IPreMessageSentExtend).callsFake(async (_event, message) => answeredByApps(message, { attachments }));
			appModifiesWith({ msg: 'edited by app' });

			const options = { skipNotifications: true };
			const sent = await sendMessage(user, { msg: 'hello' }, room, options);

			const expected = { _id: 'id-from-apps', msg: 'edited by app', attachments, rid: room._id, mentions: [] };
			expect(writes.insertOne).to.have.lengthOf(1);
			expect(writes.insertOne[0][0]).to.deep.include(expected);
			expect(sent).to.deep.include(expected);
			expectAnnouncedOnce(sent);
			sinon.assert.calledWithExactly(afterSaveMessage, sent, room, user, { options });
		});

		it('should reject a script link added by the app', async () => {
			appModifiesWith({ attachments: [{ title: 'Ticket', title_link: 'javascript:alert(1)' }] });

			await expect(sendMessage(user, { msg: 'hello' }, room)).to.be.rejectedWith('Invalid href value provided');

			expectNothingSaved();
			expectNotAnnounced();
		});

		it('should reject an alias added by the app when the sender may not impersonate', async () => {
			appModifiesWith({ alias: 'The CEO' });

			await expect(sendMessage(user, { msg: 'hello' }, room)).to.be.rejectedWith('Not enough permission');

			sinon.assert.calledOnceWithExactly(hasPermissionAsync, user._id, 'message-impersonate', room._id);
			expectNothingSaved();
			expectNotAnnounced();
		});
	});

	[{ upsert: false }, { upsert: true }].forEach((options) => {
		describe(`when the save is cancelled with upsert ${options.upsert ? 'enabled' : 'disabled'}`, () => {
			it('should not process, save or announce a message an app prevents', async () => {
				triggerEvent.withArgs(AppEvents.IPreMessageSentPrevent, sinon.match({ _id: 'message-id', msg: 'hello' })).resolves(true);

				const sent = await sendMessage(user, { _id: 'message-id', msg: 'hello' }, room, options);

				expect(sent).to.equal(undefined);
				sinon.assert.neverCalledWith(triggerEvent, AppEvents.IPreMessageSentExtend);
				sinon.assert.neverCalledWith(triggerEvent, AppEvents.IPreMessageSentModify);
				sinon.assert.notCalled(beforeSave);
				expectNothingSaved();
				expectNotAnnounced();
			});

			it('should not save or announce a message that Message.beforeSave drops', async () => {
				beforeSave.resolves(undefined);

				const sent = await sendMessage(user, { _id: 'message-id', msg: 'hello' }, room, options);

				expect(sent).to.equal(undefined);
				expectNothingSaved();
				expectNotAnnounced();
			});
		});
	});

	it('should not save or announce a message again when its id already exists', async () => {
		findOneById.withArgs('message-id').resolves({ _id: 'message-id' });

		const sent = await sendMessage(user, { _id: 'message-id', msg: 'hello' }, room);

		expect(sent).to.equal(undefined);
		expectNothingSaved();
		expectNotAnnounced();
	});

	it('should not announce a message that could not be saved', async () => {
		insertOne.rejects(new Error('write failed'));

		await expect(sendMessage(user, { msg: 'hello' }, room)).to.be.rejectedWith('write failed');

		expectNotAnnounced();
	});

	describe('when upsert is enabled', () => {
		it("should replace the sender's message that has the same id and announce it", async () => {
			const sent = await sendMessage(user, { _id: 'message-id', msg: 'hello' }, room, { upsert: true });

			expect(writes.insertOne).to.deep.equal([]);
			expect(writes.updateOne).to.have.lengthOf(1);
			const [[filter, { $set: fields }, options]] = writes.updateOne;
			expect(filter).to.deep.equal({ '_id': 'message-id', 'u._id': user._id });
			expect(fields).to.include({ msg: 'hello', rid: room._id }).and.not.have.property('_id');
			expect(options).to.deep.equal({ upsert: true });
			expect(sent).to.include({ _id: 'message-id', msg: 'hello' });
			expectAnnouncedOnce(sent);
		});

		it('should insert a message that has no id when apps are not loaded', async () => {
			isLoaded.returns(false);

			const sent = await sendMessage(user, { msg: 'hello' }, room, { upsert: true });

			expect(writes.updateOne).to.deep.equal([]);
			expect(writes.insertOne).to.have.lengthOf(1);
			expect(writes.insertOne[0][0]).to.include({ msg: 'hello', rid: room._id });
			expect(sent).to.include({ _id: 'id-from-insert' });
			sinon.assert.notCalled(triggerEvent);
		});
	});

	it('should save the message as unread when read receipts are enabled', async () => {
		getSetting.withArgs('Message_Read_Receipt_Enabled').returns(true);

		await sendMessage(user, { msg: 'hello' }, room);

		expect(writes.insertOne[0][0]).to.include({ unread: true });
	});

	it('should not mark the message as unread when read receipts are disabled', async () => {
		getSetting.withArgs('Message_Read_Receipt_Enabled').returns(false);

		await sendMessage(user, { msg: 'hello' }, room);

		expect(writes.insertOne[0][0]).to.not.have.property('unread');
	});

	it('should tell apps about a system message through its own event', async () => {
		const sent = await sendMessage(user, { t: 'uj', msg: user.username }, room);

		expectAnnouncedOnce(sent, AppEvents.IPostSystemMessageSent);
	});

	[
		{ missing: 'user', sender: undefined, message: { msg: 'hello' }, target: room },
		{ missing: 'message', sender: user, message: undefined, target: room },
		{ missing: 'room id', sender: user, message: { msg: 'hello' }, target: {} },
	].forEach(({ missing, sender, message, target }) => {
		it(`should return false without saving or announcing anything when the ${missing} is missing`, async () => {
			expect(await sendMessage(sender, message, target)).to.equal(false);

			expectNothingSaved();
			expectNotAnnounced();
		});
	});

	describe('thread id normalization (tmid)', () => {
		[null, undefined, ''].forEach((tmid) => {
			it(`should strip ${JSON.stringify(tmid)} tmid in prepareMessageObject`, () => {
				const message: Record<string, unknown> = { rid: room._id, msg: 'hello', tmid };

				prepareMessageObject(message, room._id, user);

				expect(message).to.not.have.property('tmid');
			});
		});

		it('should keep a non-empty string tmid in prepareMessageObject', () => {
			const message: Record<string, unknown> = { rid: room._id, msg: 'reply', tmid: 'parent-id' };

			prepareMessageObject(message, room._id, user);

			expect(message.tmid).to.equal('parent-id');
		});

		it('should not persist a tmid property when tmid is null', async () => {
			isLoaded.returns(false);

			const sent = await sendMessage(user, { msg: 'hello', tmid: null } as unknown as Partial<IMessage>, room);

			expect(writes.insertOne).to.have.lengthOf(1);
			expect(writes.insertOne[0][0]).to.not.have.property('tmid');
			expect(sent).to.not.have.property('tmid');
		});
	});
});
