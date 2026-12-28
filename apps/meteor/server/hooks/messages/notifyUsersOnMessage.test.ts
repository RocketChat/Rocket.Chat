import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IMessage } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeMessage, createFakeRoom } from '../../../tests/mocks/data';

const cursor = (docs: unknown[] = []) => ({ toArray: sinon.stub().resolves(docs) });

const modelsMock = {
	Messages: { findOneById: sinon.stub() },
	Rooms: { setIncMsgCountAndSetLastMessageUpdateQuery: sinon.stub(), getIncMsgCountUpdateQuery: sinon.stub() },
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
};
const settingsValues = new Map<string, unknown>();
const notifyOnSubscriptionChangedMock = sinon.stub();

let notifyUsersOnMessage: typeof import('./notifyUsersOnMessage').notifyUsersOnMessage;

describe('notifyUsersOnMessage', () => {
	before(async () => {
		mock.module('../../lib/callbacks', {
			exports: {
				callbacks: {
					run: async (_hook: string, mentionIds: string[]) => mentionIds,
					add: sinon.stub(),
					priority: { MEDIUM: 'medium' },
				},
			},
		});
		mock.module('../../lib/notifyListener', {
			exports: {
				notifyOnSubscriptionChanged: notifyOnSubscriptionChangedMock,
				notifyOnSubscriptionChangedByRoomIdAndUserId: sinon.stub(),
				notifyOnSubscriptionChangedByRoomIdAndUserIds: sinon.stub(),
			},
		});
		mock.module('../../settings', { exports: { settings: { get: (key: string) => settingsValues.get(key) } } });
		({ notifyUsersOnMessage } = await import('./notifyUsersOnMessage'));
	});

	after(() => mock.restoreAll());

	const room = createFakeRoom({ t: 'c' });
	const sender = { _id: 'senderId', username: 'sender' };
	const parentMessage = createFakeMessage({
		rid: room._id,
		u: { _id: 'parentAuthorId', username: 'parentAuthor' },
		tcount: 2,
		replies: ['followerId'],
	});

	const send = (overrides: Partial<IMessage> = {}) =>
		notifyUsersOnMessage(createFakeMessage({ rid: room._id, ts: new Date(), u: sender, ...overrides }), room, {} as any);
	const sendToThreadAndRoom = (overrides: Partial<IMessage> = {}) => send({ tmid: parentMessage._id, tshow: true, ...overrides });

	before(() => {
		mockModel('Messages', modelsMock.Messages);
		mockModel('Rooms', modelsMock.Rooms);
		mockModel('Subscriptions', modelsMock.Subscriptions);
	});

	beforeEach(() => {
		[modelsMock.Messages, modelsMock.Rooms, modelsMock.Subscriptions].forEach((model) =>
			Object.values(model).forEach((stub) => stub.reset()),
		);
		modelsMock.Messages.findOneById.resolves(parentMessage);
		modelsMock.Subscriptions.findByRoomWithUserHighlights.returns(cursor());
		modelsMock.Subscriptions.findByRoomIdAndNotAlertOrOpenExcludingUserIds.returns(cursor());
		modelsMock.Subscriptions.setAsReadByRoomIdAndUserId.resolves({ modifiedCount: 0 });
		notifyOnSubscriptionChangedMock.reset();
		settingsValues.clear();
		settingsValues.set('Unread_Count', 'all_messages');
	});

	describe('a thread reply also sent to the room', () => {
		it('should mark the room unread for its members and read for the sender', async () => {
			await sendToThreadAndRoom();

			expect(modelsMock.Subscriptions.setAlertForRoomIdExcludingUserId.calledWith(room._id, sender._id)).to.be.true;
			expect(modelsMock.Subscriptions.setOpenForRoomIdExcludingUserId.calledWith(room._id, sender._id)).to.be.true;
			expect(modelsMock.Subscriptions.setAsReadByRoomIdAndUserId.calledWith(room._id, sender._id)).to.be.true;
		});

		it('should not count it in the room for the thread followers', async () => {
			await sendToThreadAndRoom();

			const [, excludedUserIds] = modelsMock.Subscriptions.incUnreadForRoomIdExcludingUserIds.firstCall.args;
			expect(excludedUserIds).to.include.members([sender._id, 'followerId']);
		});

		it('should not count it in the room for the parent author on the first reply', async () => {
			modelsMock.Messages.findOneById.resolves({ ...parentMessage, tcount: 0, replies: undefined });

			await sendToThreadAndRoom();

			const [, excludedUserIds] = modelsMock.Subscriptions.incUnreadForRoomIdExcludingUserIds.firstCall.args;
			expect(excludedUserIds).to.include.members([sender._id, 'parentAuthorId']);
		});

		it('should not count it in the room for users who followed the message before its first reply', async () => {
			modelsMock.Messages.findOneById.resolves({ ...parentMessage, tcount: 0, replies: ['earlyFollowerId'] });

			await sendToThreadAndRoom();

			const [, excludedUserIds] = modelsMock.Subscriptions.incUnreadForRoomIdExcludingUserIds.firstCall.args;
			expect(excludedUserIds).to.include.members(['earlyFollowerId', 'parentAuthorId']);
		});

		it('should not count it in the room for the parent author when nobody follows the thread anymore', async () => {
			modelsMock.Messages.findOneById.resolves({ ...parentMessage, replies: [] });

			await sendToThreadAndRoom();

			const [, excludedUserIds] = modelsMock.Subscriptions.incUnreadForRoomIdExcludingUserIds.firstCall.args;
			expect(excludedUserIds).to.include.members(['parentAuthorId']);
		});

		it('should not count it in the room for either member on the first reply in a direct message', async () => {
			const dm = createFakeRoom({ t: 'd', uids: [sender._id, 'otherMemberId'] });
			settingsValues.set('Unread_Count_DM', 'all_messages');
			modelsMock.Messages.findOneById.resolves({ ...parentMessage, tcount: 0, replies: undefined });

			await notifyUsersOnMessage(
				createFakeMessage({ rid: dm._id, ts: new Date(), u: sender, tmid: parentMessage._id, tshow: true }),
				dm,
				{} as any,
			);

			const [, excludedUserIds] = modelsMock.Subscriptions.incUnreadForRoomIdExcludingUserIds.firstCall.args;
			expect(excludedUserIds).to.include.members(['otherMemberId']);
		});

		it('should not count it in the room for a highlighted user', async () => {
			modelsMock.Subscriptions.findByRoomWithUserHighlights.returns(cursor([{ userHighlights: ['deploy'], u: { _id: 'highlightedId' } }]));

			await sendToThreadAndRoom({ msg: 'ready to deploy' });

			const [, excludedUserIds] = modelsMock.Subscriptions.incUnreadForRoomIdExcludingUserIds.firstCall.args;
			expect(excludedUserIds).to.include.members(['highlightedId']);
			expect(modelsMock.Subscriptions.incUserMentionsAndUnreadForRoomIdAndUserIds.called).to.be.false;
		});

		it('should not count a user mention in the room', async () => {
			await sendToThreadAndRoom({ mentions: [{ _id: 'mentionedId', username: 'mentioned', type: 'user' }] });

			expect(modelsMock.Subscriptions.incUserMentionsAndUnreadForRoomIdAndUserIds.called).to.be.false;
			const [, excludedUserIds] = modelsMock.Subscriptions.incUnreadForRoomIdExcludingUserIds.firstCall.args;
			expect(excludedUserIds).to.include.members(['mentionedId']);
			expect(modelsMock.Subscriptions.setAlertForRoomIdExcludingUserId.calledWith(room._id, sender._id)).to.be.true;
		});

		it('should count a user mention in the room when the thread message no longer exists', async () => {
			modelsMock.Messages.findOneById.resolves(null);

			await sendToThreadAndRoom({ mentions: [{ _id: 'mentionedId', username: 'mentioned', type: 'user' }] });

			const [, mentionedUserIds] = modelsMock.Subscriptions.incUserMentionsAndUnreadForRoomIdAndUserIds.firstCall.args;
			expect(mentionedUserIds).to.have.members(['mentionedId']);
		});

		it('should count a group mention in the room for everyone but the sender and thread followers', async () => {
			await sendToThreadAndRoom({ mentions: [{ _id: 'all', username: 'all' }] });

			const [, excludedUserIds] = modelsMock.Subscriptions.incGroupMentionsAndUnreadForRoomIdExcludingUserIds.firstCall.args;
			expect(excludedUserIds).to.have.members([sender._id, 'followerId']);
		});

		it('should count a group mention in the room even when the reply also mentions a user', async () => {
			await sendToThreadAndRoom({
				mentions: [
					{ _id: 'all', username: 'all' },
					{ _id: 'mentionedId', username: 'mentioned', type: 'user' },
				],
			});

			const [, excludedUserIds] = modelsMock.Subscriptions.incGroupMentionsAndUnreadForRoomIdExcludingUserIds.firstCall.args;
			expect(excludedUserIds).to.have.members([sender._id, 'followerId', 'mentionedId']);
		});

		it('should send counters in real time only to members the thread does not count it for', async () => {
			const subscription = (uid: string) => ({ u: { _id: uid }, unread: 0, userMentions: 0, groupMentions: 0 });
			modelsMock.Subscriptions.findByRoomIdAndNotAlertOrOpenExcludingUserIds.returns(
				cursor([subscription('followerId'), subscription('memberId')]),
			);

			await sendToThreadAndRoom();

			const updates = notifyOnSubscriptionChangedMock.getCalls().map(({ args: [sub] }) => sub);
			expect(updates.find((sub) => sub.u._id === 'followerId')).to.include({ alert: true, open: true, unread: 0 });
			expect(updates.find((sub) => sub.u._id === 'memberId')).to.include({ alert: true, open: true, unread: 1 });
		});
	});

	it('should not touch room subscriptions for a reply sent only to the thread', async () => {
		await send({ tmid: parentMessage._id });

		expect(modelsMock.Subscriptions.setAlertForRoomIdExcludingUserId.called).to.be.false;
		expect(modelsMock.Subscriptions.setOpenForRoomIdExcludingUserId.called).to.be.false;
		expect(modelsMock.Subscriptions.setAsReadByRoomIdAndUserId.called).to.be.false;
		expect(modelsMock.Subscriptions.incUnreadForRoomIdExcludingUserIds.called).to.be.false;
		expect(modelsMock.Messages.findOneById.called).to.be.false;
	});

	it('should count a room message for everyone but the sender', async () => {
		await send();

		const [, excludedUserIds] = modelsMock.Subscriptions.incUnreadForRoomIdExcludingUserIds.firstCall.args;
		expect(excludedUserIds).to.have.members([sender._id]);
		expect(modelsMock.Messages.findOneById.called).to.be.false;
	});

	it('should not count a group mention for a user the message also mentions by name', async () => {
		const subscription = (uid: string) => ({ u: { _id: uid }, unread: 0, userMentions: 0, groupMentions: 0 });
		modelsMock.Subscriptions.findByRoomIdAndNotAlertOrOpenExcludingUserIds.returns(
			cursor([subscription('mentionedId'), subscription('memberId')]),
		);

		await send({
			mentions: [
				{ _id: 'all', username: 'all' },
				{ _id: 'mentionedId', username: 'mentioned', type: 'user' },
			],
		});

		const [, excludedUserIds] = modelsMock.Subscriptions.incGroupMentionsAndUnreadForRoomIdExcludingUserIds.firstCall.args;
		expect(excludedUserIds).to.have.members([sender._id, 'mentionedId']);

		const updates = notifyOnSubscriptionChangedMock.getCalls().map(({ args: [sub] }) => sub);
		expect(updates.find((sub) => sub.u._id === 'mentionedId')).to.include({ unread: 1, userMentions: 1, groupMentions: 0 });
		expect(updates.find((sub) => sub.u._id === 'memberId')).to.include({ unread: 1, userMentions: 0, groupMentions: 1 });
	});

	it('should keep the live unread count unchanged for a user mention when only group mentions count', async () => {
		settingsValues.set('Unread_Count', 'group_mentions_only');
		modelsMock.Subscriptions.findByRoomIdAndNotAlertOrOpenExcludingUserIds.returns(
			cursor([{ u: { _id: 'mentionedId' }, unread: 2, userMentions: 0 }]),
		);

		await send({ mentions: [{ _id: 'mentionedId', username: 'mentioned', type: 'user' }] });

		expect(modelsMock.Subscriptions.incUserMentionsAndUnreadForRoomIdAndUserIds.firstCall.args[3]).to.equal(0);
		expect(notifyOnSubscriptionChangedMock.firstCall.args[0]).to.include({ unread: 2, userMentions: 1, alert: true });
	});

	it('should keep the live unread count unchanged for a group mention when only user mentions count', async () => {
		settingsValues.set('Unread_Count', 'user_mentions_only');
		modelsMock.Subscriptions.findByRoomIdAndNotAlertOrOpenExcludingUserIds.returns(
			cursor([{ u: { _id: 'memberId' }, unread: 2, groupMentions: 0 }]),
		);

		await send({ mentions: [{ _id: 'here', username: 'here' }] });

		expect(modelsMock.Subscriptions.incGroupMentionsAndUnreadForRoomIdExcludingUserIds.firstCall.args[4]).to.equal(0);
		expect(notifyOnSubscriptionChangedMock.firstCall.args[0]).to.include({ unread: 2, groupMentions: 1, alert: true });
	});

	it('should count a group mention as unread for a mentioned user when only group mentions count as unread', async () => {
		settingsValues.set('Unread_Count', 'group_mentions_only');

		await send({
			mentions: [
				{ _id: 'all', username: 'all' },
				{ _id: 'mentionedId', username: 'mentioned', type: 'user' },
			],
		});

		const [, mentionedUserIds, , unreadInc] = modelsMock.Subscriptions.incUserMentionsAndUnreadForRoomIdAndUserIds.firstCall.args;
		expect(mentionedUserIds).to.have.members(['mentionedId']);
		expect(unreadInc).to.equal(1);
	});
});
