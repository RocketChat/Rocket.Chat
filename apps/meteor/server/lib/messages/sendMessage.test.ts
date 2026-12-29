import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import type { IMessage } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import { MongoServerError } from 'mongodb';
import sinon from 'sinon';

const findOneById = sinon.stub();
const insertOne = sinon.stub();
const updateOne = sinon.stub();
const afterSaveMessage = sinon.stub();
const notifyOnRoomChangedById = sinon.stub();
const triggerEvent = sinon.stub();
const beforeSave = sinon.stub();
const hasPermissionAsync = sinon.stub();
const reportInvalidBlocks = sinon.stub();

let sendMessage: typeof import('./sendMessage').sendMessage;

const user = { _id: 'user-1', username: 'alice', name: 'Alice' };
const room = { _id: 'room-1' };

const makeExistingMessage = (overrides: Partial<IMessage> = {}): IMessage => ({
	_id: 'msg-1',
	rid: room._id,
	msg: 'hello',
	ts: new Date('2026-12-20T00:00:00.000Z'),
	u: { _id: user._id, username: user.username, name: user.name },
	_updatedAt: new Date('2026-12-20T00:00:00.000Z'),
	...overrides,
});

const makeDuplicateKeyError = () =>
	new MongoServerError({ code: 11000, message: 'E11000 duplicate key error collection: rocketchat.rocketchat_message index: _id_' });

describe('sendMessage', () => {
	before(async () => {
		mock.module('@rocket.chat/apps', {
			exports: {
				AppEvents: {
					IPreMessageSentPrevent: 'IPreMessageSentPrevent',
					IPreMessageSentExtend: 'IPreMessageSentExtend',
					IPreMessageSentModify: 'IPreMessageSentModify',
					IPostSystemMessageSent: 'IPostSystemMessageSent',
					IPostMessageSent: 'IPostMessageSent',
				},
				Apps: {
					self: {
						isLoaded: () => true,
						triggerEvent,
					},
				},
			},
		});
		mock.module('@rocket.chat/core-services', {
			exports: {
				ClientSafeError,
				Message: { beforeSave },
			},
		});
		mock.module('../../hooks/messages/afterSaveMessage', { exports: { afterSaveMessage } });
		mock.module('../../settings', { exports: { settings: { get: () => false } } });
		mock.module('../authorization/hasPermission', { exports: { hasPermissionAsync } });
		mock.module('../media/file-upload', { exports: { FileUpload: { getPath: () => '/file-upload/' } } });
		mock.module('../messaging/validateCustomMessageFields', { exports: { validateCustomMessageFields: sinon.stub() } });
		mock.module('../notifyListener', { exports: { notifyOnRoomChangedById } });
		mock.module('../uikit/reportInvalidBlocks', { exports: { reportInvalidBlocks } });

		mockModel('Messages', { findOneById, insertOne, updateOne });

		({ sendMessage } = await import('./sendMessage'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		findOneById.reset();
		insertOne.reset();
		updateOne.reset();
		afterSaveMessage.reset();
		notifyOnRoomChangedById.reset();
		triggerEvent.reset();
		beforeSave.reset();
		hasPermissionAsync.reset();
		reportInvalidBlocks.reset();

		triggerEvent.callsFake(async (event: string, msg: unknown) => {
			if (event === 'IPreMessageSentPrevent') {
				return false;
			}
			return msg;
		});
		beforeSave.callsFake(async ({ message }: { message: IMessage }) => message);
		afterSaveMessage.resolves();
		hasPermissionAsync.resolves(true);
	});

	it('should insert a new message and run post-save side effects', async () => {
		findOneById.resolves(null);
		insertOne.resolves({ insertedId: 'msg-1' });

		const result = await sendMessage(user, { _id: 'msg-1', msg: 'hello' }, room);

		expect(result).to.include({ _id: 'msg-1', rid: room._id, msg: 'hello' });
		expect(insertOne.calledOnce).to.equal(true);
		expect(afterSaveMessage.calledOnce).to.equal(true);
		expect(notifyOnRoomChangedById.calledOnceWithExactly(room._id)).to.equal(true);
		expect(triggerEvent.calledWith('IPostMessageSent')).to.equal(true);
	});

	it('should return the existing message on retry when sender and room match without re-running side effects', async () => {
		const existing = makeExistingMessage();
		findOneById.resolves(existing);

		const result = await sendMessage(user, { _id: 'msg-1', msg: 'hello' }, room);

		expect(result).to.equal(existing);
		expect(insertOne.called).to.equal(false);
		expect(afterSaveMessage.called).to.equal(false);
		expect(notifyOnRoomChangedById.called).to.equal(false);
		expect(triggerEvent.calledWith('IPostMessageSent')).to.equal(false);
	});

	it('should reject retries with an existing _id belonging to a different sender', async () => {
		findOneById.resolves(makeExistingMessage({ u: { _id: 'other-user', username: 'bob', name: 'Bob' } }));

		await expect(sendMessage(user, { _id: 'msg-1', msg: 'hello' }, room)).to.be.rejectedWith(ClientSafeError, 'Not allowed');
		expect(insertOne.called).to.equal(false);
		expect(afterSaveMessage.called).to.equal(false);
		expect(notifyOnRoomChangedById.called).to.equal(false);
	});

	it('should reject retries with an existing _id belonging to a different room', async () => {
		findOneById.resolves(makeExistingMessage({ rid: 'other-room' }));

		await expect(sendMessage(user, { _id: 'msg-1', msg: 'hello' }, room)).to.be.rejectedWith(ClientSafeError, 'Not allowed');
		expect(insertOne.called).to.equal(false);
		expect(afterSaveMessage.called).to.equal(false);
		expect(notifyOnRoomChangedById.called).to.equal(false);
	});

	it('should reject retries when the existing message is hidden', async () => {
		findOneById.resolves(makeExistingMessage({ _hidden: true }));

		await expect(sendMessage(user, { _id: 'msg-1', msg: 'hello' }, room)).to.be.rejectedWith(ClientSafeError, 'Not allowed');
		expect(insertOne.called).to.equal(false);
		expect(afterSaveMessage.called).to.equal(false);
		expect(notifyOnRoomChangedById.called).to.equal(false);
	});

	it('should return the existing message when a concurrent insert fails with E11000 and sender and room match', async () => {
		const existing = makeExistingMessage();
		findOneById.onFirstCall().resolves(null);
		findOneById.onSecondCall().resolves(existing);
		insertOne.rejects(makeDuplicateKeyError());

		const result = await sendMessage(user, { _id: 'msg-1', msg: 'hello' }, room);

		expect(result).to.equal(existing);
		expect(findOneById.calledTwice).to.equal(true);
		expect(afterSaveMessage.called).to.equal(false);
		expect(notifyOnRoomChangedById.called).to.equal(false);
		expect(triggerEvent.calledWith('IPostMessageSent')).to.equal(false);
	});

	it('should reject a concurrent E11000 collision when the existing message belongs to another sender or room', async () => {
		findOneById.onFirstCall().resolves(null);
		findOneById.onSecondCall().resolves(makeExistingMessage({ u: { _id: 'other-user', username: 'bob', name: 'Bob' } }));
		insertOne.rejects(makeDuplicateKeyError());

		await expect(sendMessage(user, { _id: 'msg-1', msg: 'hello' }, room)).to.be.rejectedWith(ClientSafeError, 'Not allowed');
		expect(afterSaveMessage.called).to.equal(false);
		expect(notifyOnRoomChangedById.called).to.equal(false);
	});

	it('should rethrow E11000 when the existing message cannot be found on re-read', async () => {
		const dupError = makeDuplicateKeyError();
		findOneById.resolves(null);
		insertOne.rejects(dupError);

		await expect(sendMessage(user, { _id: 'msg-1', msg: 'hello' }, room)).to.be.rejectedWith(dupError);
	});

	it('should rethrow non-duplicate insert errors without re-reading the message', async () => {
		const insertError = new Error('connection reset');
		findOneById.resolves(null);
		insertOne.rejects(insertError);

		await expect(sendMessage(user, { _id: 'msg-1', msg: 'hello' }, room)).to.be.rejectedWith(insertError);
		expect(findOneById.calledOnce).to.equal(true);
	});
});
