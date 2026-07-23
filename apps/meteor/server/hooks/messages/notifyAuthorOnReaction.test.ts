import { before, beforeEach, describe, it, mock } from 'node:test';

import type { IMessage, IRoom, IUser } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const message = {
	_id: 'msg1',
	rid: 'room1',
	msg: 'hello',
	u: { _id: 'author', username: 'author', name: 'Author' },
} as unknown as IMessage;

const room = { _id: 'room1', t: 'c' } as IRoom;
const reactor = { _id: 'reactor', username: 'reactor', name: 'Reactor' } as IUser;

const modelsMock = {
	Users: { findOneById: sinon.stub() },
	Subscriptions: { findOneByRoomIdAndUserId: sinon.stub() },
};
const notifyDesktopUserStub = sinon.stub();
const shouldNotifyDesktopStub = sinon.stub();
const shortnameToUnicodeStub = sinon.stub();
const callbacksAddStub = sinon.stub();
const callbacksRemoveStub = sinon.stub();
let watchCallback: (enabled: boolean) => void;

let notifyAuthorOnReaction: typeof import('./notifyAuthorOnReaction').notifyAuthorOnReaction;

before(async () => {
	mock.module('../../../lib/emoji-native/shortnameToUnicode', { exports: { shortnameToUnicode: shortnameToUnicodeStub } });
	mock.module('../../lib/callbacks', {
		exports: { callbacks: { add: callbacksAddStub, remove: callbacksRemoveStub, priority: { LOW: 'low' } } },
	});
	mock.module('../../lib/i18n', { exports: { i18n: { t: sinon.stub().returns('reacted') } } });
	mock.module('../../lib/notifications/message/desktop', {
		exports: { notifyDesktopUser: notifyDesktopUserStub, shouldNotifyDesktop: shouldNotifyDesktopStub },
	});
	mock.module('../../settings', {
		exports: {
			settings: {
				watch: (_key: string, fn: (enabled: boolean) => void) => {
					watchCallback = fn;
				},
				get: sinon.stub().returns(true),
			},
		},
	});
	({ notifyAuthorOnReaction } = await import('./notifyAuthorOnReaction'));
});

describe('notifyAuthorOnReaction', () => {
	before(() => {
		mockModel('Users', modelsMock.Users);
		mockModel('Subscriptions', modelsMock.Subscriptions);
	});

	beforeEach(() => {
		notifyDesktopUserStub.reset();
		notifyDesktopUserStub.resolves();
		shouldNotifyDesktopStub.reset();
		shouldNotifyDesktopStub.returns(true);
		shortnameToUnicodeStub.reset();
		shortnameToUnicodeStub.returnsArg(0);
		callbacksAddStub.reset();
		callbacksRemoveStub.reset();
		modelsMock.Users.findOneById.reset();
		modelsMock.Users.findOneById.resolves({ _id: 'author', status: 'online', statusConnection: 'online' });
		modelsMock.Subscriptions.findOneByRoomIdAndUserId.reset();
		modelsMock.Subscriptions.findOneByRoomIdAndUserId.resolves({ desktopNotifications: 'all', disableNotifications: false });
	});

	it('does not notify when user reacts to their own message', async () => {
		await notifyAuthorOnReaction(message, { user: { _id: 'author' } as IUser, reaction: ':smile:', room });
		expect(notifyDesktopUserStub.called).to.be.false;
	});

	it('does not notify when the author opted out via preference', async () => {
		modelsMock.Users.findOneById.resolves({
			_id: 'author',
			status: 'online',
			statusConnection: 'online',
			settings: { preferences: { receiveReactionNotifications: false } },
		});
		await notifyAuthorOnReaction(message, { user: reactor, reaction: ':smile:', room });
		expect(notifyDesktopUserStub.called).to.be.false;
	});

	it('does not notify when author has no subscription', async () => {
		modelsMock.Subscriptions.findOneByRoomIdAndUserId.resolves(null);
		await notifyAuthorOnReaction(message, { user: reactor, reaction: ':smile:', room });
		expect(notifyDesktopUserStub.called).to.be.false;
	});

	it('does not notify when the author disabled notifications for the room', async () => {
		modelsMock.Subscriptions.findOneByRoomIdAndUserId.resolves({ desktopNotifications: 'all', disableNotifications: true });
		await notifyAuthorOnReaction(message, { user: reactor, reaction: ':smile:', room });
		expect(notifyDesktopUserStub.called).to.be.false;
	});

	it('does not notify when desktop notifications are gated off', async () => {
		shouldNotifyDesktopStub.returns(false);
		await notifyAuthorOnReaction(message, { user: reactor, reaction: ':smile:', room });
		expect(notifyDesktopUserStub.called).to.be.false;
	});

	it('notifies the author with a resolved unicode body when another user reacts', async () => {
		await notifyAuthorOnReaction(message, { user: reactor, reaction: ':smile:', room });
		expect(notifyDesktopUserStub.calledOnce).to.be.true;
		expect(shortnameToUnicodeStub.calledWith(':smile:')).to.be.true;
		expect(notifyDesktopUserStub.firstCall.firstArg).to.include({ userId: 'author', notificationMessage: 'reacted' });
	});

	describe('global toggle', () => {
		it('registers the hook when Reaction_Notifications_Enabled is on', () => {
			watchCallback(true);
			expect(callbacksAddStub.calledWith('afterSetReaction', notifyAuthorOnReaction, 'low', 'notifyAuthorOnReaction')).to.be.true;
		});

		it('removes the hook when Reaction_Notifications_Enabled is off', () => {
			watchCallback(false);
			expect(callbacksRemoveStub.calledWith('afterSetReaction', 'notifyAuthorOnReaction')).to.be.true;
		});
	});
});
