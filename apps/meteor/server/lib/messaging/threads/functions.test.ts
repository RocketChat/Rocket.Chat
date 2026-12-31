import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IMessage, ISubscription } from '@rocket.chat/core-typings';
import { MessagesRaw } from '@rocket.chat/models';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import { MongoClient } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import sinon from 'sinon';

import { createFakeRoom, createFakeUser } from '../../../../tests/mocks/data';

const Subscriptions = { findOneByRoomIdAndUserId: sinon.stub(), removeUnreadThreadByRoomIdAndUserId: sinon.stub() };
const NotificationQueue = { clearQueueByUserId: sinon.stub() };

let readThread: typeof import('./functions').readThread;

describe('readThread', () => {
	let mongod: MongoMemoryServer;
	let client: MongoClient;
	let messages: MessagesRaw;

	before(async () => {
		mongod = await MongoMemoryServer.create();
		client = await MongoClient.connect(mongod.getUri());
		messages = new MessagesRaw(client.db('read_thread_test'));

		mock.module('../../../hooks/messages/notifyUsersOnMessage', {
			exports: { getMentions: sinon.stub(), getUserIdsFromHighlights: sinon.stub() },
		});
		mock.module('../../callbacks', { exports: { callbacks: { runAsync: sinon.stub() } } });
		mock.module('../../notifyListener', {
			exports: {
				notifyOnSubscriptionChangedByRoomIdAndUserIds: sinon.stub(),
				notifyOnSubscriptionChangedByRoomIdAndUserId: sinon.stub(),
			},
		});
		({ readThread } = await import('./functions'));
	});

	after(async () => {
		mock.restoreAll();
		await client.close();
		await mongod.stop();
	});

	const user = createFakeUser();
	const room = createFakeRoom();
	const tmid = 'thread-id';
	const joinedAt = new Date('2026-01-01T09:00:00Z');
	const lastSeen = new Date('2026-01-01T10:00:00Z');
	const beforeLastSeen = new Date('2026-01-01T09:30:00Z');
	const afterLastSeen = new Date('2026-01-01T10:30:00Z');

	before(() => {
		mockModel('Messages', messages);
		mockModel('Subscriptions', Subscriptions);
		mockModel('NotificationQueue', NotificationQueue);
	});

	beforeEach(async () => {
		await messages.deleteMany({});
		Subscriptions.findOneByRoomIdAndUserId.reset();
		Subscriptions.removeUnreadThreadByRoomIdAndUserId.reset();
		Subscriptions.removeUnreadThreadByRoomIdAndUserId.resolves({ modifiedCount: 1 });
	});

	const sender = { _id: 'sender-id', username: 'sender' };

	const roomMessage = (overrides: Partial<IMessage> = {}): IMessage => ({
		_id: 'message-id',
		_updatedAt: afterLastSeen,
		rid: room._id,
		msg: 'message',
		ts: afterLastSeen,
		u: sender,
		...overrides,
	});

	const readWith = async (stored: IMessage[], subscription: Partial<ISubscription> = {}) => {
		if (stored.length) {
			await messages.insertMany(stored);
		}
		Subscriptions.findOneByRoomIdAndUserId.resolves({ rid: room._id, ts: joinedAt, ls: lastSeen, tunread: [tmid], ...subscription });

		await readThread({ user, room, tmid });
	};

	const expectAlertCleared = (cleared: boolean) =>
		sinon.assert.calledOnceWithExactly(Subscriptions.removeUnreadThreadByRoomIdAndUserId, room._id, user._id, tmid, cleared);

	it('keeps the alert when the room has an unread message', async () => {
		await readWith([roomMessage()]);

		expectAlertCleared(false);
	});

	it('clears the alert when the room message was already seen', async () => {
		await readWith([roomMessage({ ts: beforeLastSeen })]);

		expectAlertCleared(true);
	});

	it('clears the alert when the room message is exactly as old as the last visit', async () => {
		await readWith([roomMessage({ ts: lastSeen })]);

		expectAlertCleared(true);
	});

	it('clears the alert when the room has no messages', async () => {
		await readWith([]);

		expectAlertCleared(true);
	});

	it('compares with the join date when the user never read the room', async () => {
		await readWith([roomMessage({ ts: beforeLastSeen })], { ls: undefined });

		expectAlertCleared(false);
	});

	it('keeps the alert when another thread is still unread', async () => {
		await readWith([], { tunread: [tmid, 'another-thread'] });

		expectAlertCleared(false);
	});

	it('clears the alert when only a reply inside a thread is unread', async () => {
		await readWith([roomMessage({ tmid })]);

		expectAlertCleared(true);
	});

	it('clears the alert when the unread message is a reply of the same thread also sent to the room', async () => {
		await readWith([roomMessage({ tmid, tshow: true })]);

		expectAlertCleared(true);
	});

	it('keeps the alert when the unread message is a reply of another thread also sent to the room', async () => {
		await readWith([roomMessage({ tmid: 'another-thread', tshow: true })]);

		expectAlertCleared(false);
	});

	it('clears the alert when the unread message is from an ignored user', async () => {
		await readWith([roomMessage()], { ignored: [sender._id] });

		expectAlertCleared(true);
	});

	it('clears the alert when the unread message is from the reader', async () => {
		await readWith([roomMessage({ u: { _id: user._id, username: 'reader' } })]);

		expectAlertCleared(true);
	});

	it('clears the alert when the unread message was deleted', async () => {
		await readWith([roomMessage({ t: 'rm', msg: '' })]);

		expectAlertCleared(true);
	});

	it('clears the alert when the unread message is hidden', async () => {
		await readWith([roomMessage({ _hidden: true })]);

		expectAlertCleared(true);
	});

	it('clears the alert when the unread message is in another room', async () => {
		await readWith([roomMessage({ rid: 'another-room' })]);

		expectAlertCleared(true);
	});

	it('keeps the alert when an older room message is unread behind messages that do not count', async () => {
		await readWith([
			roomMessage(),
			roomMessage({ _id: 'reply-id', ts: new Date('2026-01-01T10:40:00Z'), tmid, tshow: true }),
			roomMessage({ _id: 'deleted-id', ts: new Date('2026-01-01T10:50:00Z'), t: 'rm', msg: '' }),
		]);

		expectAlertCleared(false);
	});

	it('does nothing when the user is not in the room', async () => {
		Subscriptions.findOneByRoomIdAndUserId.resolves(null);

		await readThread({ user, room, tmid });

		expect(Subscriptions.removeUnreadThreadByRoomIdAndUserId.called).to.be.false;
	});
});
