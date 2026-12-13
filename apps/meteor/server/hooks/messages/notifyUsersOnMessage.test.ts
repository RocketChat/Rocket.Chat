import { before, beforeEach, describe, it, mock } from 'node:test';

import type { IMessage, IRoom, ISubscription } from '@rocket.chat/core-typings';
import type { Updater } from '@rocket.chat/models';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const cursor = <T>(items: T[]) => ({ toArray: sinon.stub().resolves(items) });

const modelsMock = {
	Subscriptions: {
		findByRoomWithUserHighlights: sinon.stub(),
		findByRoomIdAndNotAlertOrOpenExcludingUserIds: sinon.stub(),
		incUserMentionsAndUnreadForRoomIdAndUserIds: sinon.stub(),
		incGroupMentionsAndUnreadForRoomIdExcludingUserIds: sinon.stub(),
		incUnreadForRoomIdExcludingUserIds: sinon.stub(),
		setAlertForRoomIdExcludingUserId: sinon.stub(),
		setOpenForRoomIdExcludingUserId: sinon.stub(),
		setAsReadByRoomIdAndUserId: sinon.stub(),
	},
	Rooms: {
		setIncMsgCountAndSetLastMessageUpdateQuery: sinon.stub(),
		getIncMsgCountUpdateQuery: sinon.stub(),
		getLastMessageUpdateQuery: sinon.stub(),
	},
};

const callbacksRunStub = sinon.stub();
const messageContainsHighlightStub = sinon.stub();
const notifyOnSubscriptionChangedStub = sinon.stub();
const settingsGetStub = sinon.stub();

const room = { _id: 'room1', t: 'c' } as IRoom;
const roomUpdater = {} as unknown as Updater<IRoom>;

const makeMessage = (mentions: { _id: string; username: string }[]): IMessage =>
	({
		_id: 'msg1',
		rid: room._id,
		msg: 'hi',
		ts: new Date(),
		u: { _id: 'sender', username: 'sender' },
		mentions,
	}) as unknown as IMessage;

let notifyUsersOnMessage: typeof import('./notifyUsersOnMessage').notifyUsersOnMessage;

before(async () => {
	mock.module('../../lib/callbacks', {
		exports: { callbacks: { run: callbacksRunStub, add: sinon.stub(), priority: { MEDIUM: 'medium' } } },
	});
	mock.module('../../lib/notifications/message/messageContainsHighlight', {
		exports: { messageContainsHighlight: messageContainsHighlightStub },
	});
	mock.module('../../lib/notifyListener', {
		exports: {
			notifyOnSubscriptionChanged: notifyOnSubscriptionChangedStub,
			notifyOnSubscriptionChangedByRoomIdAndUserId: sinon.stub(),
			notifyOnSubscriptionChangedByRoomIdAndUserIds: sinon.stub(),
		},
	});
	mock.module('../../settings', { exports: { settings: { get: settingsGetStub } } });
	({ notifyUsersOnMessage } = await import('./notifyUsersOnMessage'));
});

describe('notifyUsersOnMessage', () => {
	before(() => {
		mockModel('Subscriptions', modelsMock.Subscriptions);
		mockModel('Rooms', modelsMock.Rooms);
	});

	beforeEach(() => {
		Object.values(modelsMock).forEach((model) => Object.values(model).forEach((stub) => stub.reset()));
		callbacksRunStub.reset();
		messageContainsHighlightStub.reset();
		notifyOnSubscriptionChangedStub.reset();
		settingsGetStub.reset();

		// beforeGetMentions returns the explicit user mentions unchanged
		callbacksRunStub.callsFake(async (_hook: string, mentionIds: string[]) => mentionIds);
		messageContainsHighlightStub.returns(false);
		settingsGetStub.returns(false);
		settingsGetStub.withArgs('Unread_Count').returns('all_messages');

		modelsMock.Subscriptions.findByRoomWithUserHighlights.returns(cursor([]));
		modelsMock.Subscriptions.findByRoomIdAndNotAlertOrOpenExcludingUserIds.returns(
			cursor([
				{ _id: 'subBob', rid: room._id, u: { _id: 'bob' }, unread: 0, userMentions: 0, groupMentions: 0 },
				{ _id: 'subCarol', rid: room._id, u: { _id: 'carol' }, unread: 0, userMentions: 0, groupMentions: 0 },
			] as unknown as ISubscription[]),
		);
		modelsMock.Subscriptions.setAsReadByRoomIdAndUserId.resolves({ modifiedCount: 0 });
	});

	for (const groupMention of ['all', 'here'] as const) {
		describe(`with @${groupMention}`, () => {
			it('counts the group mention for the other members even when the message also mentions a user directly', async () => {
				await notifyUsersOnMessage(
					makeMessage([
						{ _id: groupMention, username: groupMention },
						{ _id: 'bob', username: 'bob' },
					]),
					room,
					roomUpdater,
				);

				expect(modelsMock.Subscriptions.incUserMentionsAndUnreadForRoomIdAndUserIds.calledOnceWith(room._id, ['bob'], 1, 1, 'sender'))
					.to.be.true;
				expect(
					modelsMock.Subscriptions.incGroupMentionsAndUnreadForRoomIdExcludingUserIds.calledOnceWith(
						room._id,
						['sender', 'bob'],
						1,
						1,
						'sender',
					),
				).to.be.true;
			});

			it('counts the group mention for everyone but the sender when no user is mentioned', async () => {
				await notifyUsersOnMessage(makeMessage([{ _id: groupMention, username: groupMention }]), room, roomUpdater);

				expect(modelsMock.Subscriptions.incUserMentionsAndUnreadForRoomIdAndUserIds.called).to.be.false;
				expect(
					modelsMock.Subscriptions.incGroupMentionsAndUnreadForRoomIdExcludingUserIds.calledOnceWith(
						room._id,
						['sender'],
						1,
						1,
						'sender',
					),
				).to.be.true;
			});

			it('sends realtime updates that match the stored counters', async () => {
				await notifyUsersOnMessage(
					makeMessage([
						{ _id: groupMention, username: groupMention },
						{ _id: 'bob', username: 'bob' },
					]),
					room,
					roomUpdater,
				);

				const updates = notifyOnSubscriptionChangedStub.getCalls().map((call) => call.args[0]);
				const bob = updates.find((sub) => sub.u._id === 'bob');
				const carol = updates.find((sub) => sub.u._id === 'carol');

				// The directly mentioned user gets a user mention, not a group mention
				expect(bob).to.include({ userMentions: 1, unread: 1 });
				expect(bob).to.not.have.property('groupMentions', 1);

				// Everyone else gets the group mention
				expect(carol).to.include({ groupMentions: 1, unread: 1 });
				expect(carol).to.not.have.property('userMentions', 1);
			});
		});
	}

	it('does not count a group mention when the message only mentions a user', async () => {
		await notifyUsersOnMessage(makeMessage([{ _id: 'bob', username: 'bob' }]), room, roomUpdater);

		expect(modelsMock.Subscriptions.incUserMentionsAndUnreadForRoomIdAndUserIds.calledOnce).to.be.true;
		expect(modelsMock.Subscriptions.incGroupMentionsAndUnreadForRoomIdExcludingUserIds.called).to.be.false;
	});

	describe('Unread_Count mode', () => {
		// The mention counters always increment by one; only the unread increment follows the setting.
		const cases = [
			{ mode: 'all_messages', userUnreadInc: 1, groupUnreadInc: 1 },
			{ mode: 'user_mentions_only', userUnreadInc: 1, groupUnreadInc: 0 },
			{ mode: 'group_mentions_only', userUnreadInc: 0, groupUnreadInc: 1 },
			{ mode: 'user_and_group_mentions_only', userUnreadInc: 1, groupUnreadInc: 1 },
		] as const;

		for (const { mode, userUnreadInc, groupUnreadInc } of cases) {
			it(`counts the mention but increments unread per the ${mode} setting`, async () => {
				settingsGetStub.withArgs('Unread_Count').returns(mode);

				await notifyUsersOnMessage(
					makeMessage([
						{ _id: 'all', username: 'all' },
						{ _id: 'bob', username: 'bob' },
					]),
					room,
					roomUpdater,
				);

				expect(
					modelsMock.Subscriptions.incUserMentionsAndUnreadForRoomIdAndUserIds.calledOnceWith(
						room._id,
						['bob'],
						1,
						userUnreadInc,
						'sender',
					),
				).to.be.true;
				expect(
					modelsMock.Subscriptions.incGroupMentionsAndUnreadForRoomIdExcludingUserIds.calledOnceWith(
						room._id,
						['sender', 'bob'],
						1,
						groupUnreadInc,
						'sender',
					),
				).to.be.true;
			});
		}
	});
});
