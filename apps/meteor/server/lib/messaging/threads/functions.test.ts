import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IMessage, ISubscription } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeMessage, createFakeRoom, createFakeUser } from '../../../../tests/mocks/data';

const Rooms = { findOneById: sinon.stub() };
const Subscriptions = { findOneByRoomIdAndUserId: sinon.stub(), removeUnreadThreadByRoomIdAndUserId: sinon.stub() };
const NotificationQueue = { clearQueueByUserId: sinon.stub() };

let readThread: typeof import('./functions').readThread;

describe('readThread', () => {
	before(async () => {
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

	after(() => mock.restoreAll());

	const user = createFakeUser();
	const room = createFakeRoom({ lastMessage: undefined });
	const tmid = 'thread-id';
	const joinedAt = new Date('2026-01-01T09:00:00Z');
	const lastSeen = new Date('2026-01-01T10:00:00Z');
	const beforeLastSeen = new Date('2026-01-01T09:30:00Z');
	const afterLastSeen = new Date('2026-01-01T10:30:00Z');

	before(() => {
		mockModel('Rooms', Rooms);
		mockModel('Subscriptions', Subscriptions);
		mockModel('NotificationQueue', NotificationQueue);
	});

	beforeEach(() => {
		Rooms.findOneById.reset();
		Subscriptions.findOneByRoomIdAndUserId.reset();
		Subscriptions.removeUnreadThreadByRoomIdAndUserId.reset();
		Subscriptions.removeUnreadThreadByRoomIdAndUserId.resolves({ modifiedCount: 1 });
	});

	const readWith = async (subscription: Partial<ISubscription>, lastMessageTs?: IMessage['ts']) => {
		Subscriptions.findOneByRoomIdAndUserId.resolves({ ts: joinedAt, ls: lastSeen, tunread: [tmid], ...subscription });
		Rooms.findOneById.resolves({ _id: room._id, ...(lastMessageTs && { lastMessage: createFakeMessage({ ts: lastMessageTs }) }) });

		await readThread({ user, room, tmid });
	};

	const expectAlertCleared = (cleared: boolean) =>
		sinon.assert.calledOnceWithExactly(Subscriptions.removeUnreadThreadByRoomIdAndUserId, room._id, user._id, tmid, cleared);

	it('keeps the alert when the room has an unread message', async () => {
		await readWith({}, afterLastSeen);

		expectAlertCleared(false);
	});

	it('clears the alert when the last room message was already seen', async () => {
		await readWith({}, beforeLastSeen);

		expectAlertCleared(true);
	});

	it('clears the alert when the last room message is exactly as old as the last visit', async () => {
		await readWith({}, lastSeen);

		expectAlertCleared(true);
	});

	it('clears the alert when the room has no last message', async () => {
		await readWith({});

		expectAlertCleared(true);
	});

	it('compares with the join date when the user never read the room', async () => {
		await readWith({ ls: undefined }, beforeLastSeen);

		expectAlertCleared(false);
	});

	it('keeps the alert when another thread is still unread', async () => {
		await readWith({ tunread: [tmid, 'another-thread'] }, beforeLastSeen);

		expectAlertCleared(false);
	});

	it('does nothing when the user is not in the room', async () => {
		Subscriptions.findOneByRoomIdAndUserId.resolves(null);

		await readThread({ user, room, tmid });

		expect(Subscriptions.removeUnreadThreadByRoomIdAndUserId.called).to.be.false;
	});
});
