import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const modelsMock = {
	Messages: {
		findFilesByRoomIdPinnedTimestampAndUsers: sinon.stub(),
		findByIdPinnedTimestampLimitAndUsers: sinon.stub(),
		findByRoomIdAndMessageIds: sinon.stub(),
		findDiscussionByRoomIdPinnedTimestampAndUsers: sinon.stub(),
		removeByIdPinnedTimestampLimitAndUsers: sinon.stub(),
		findThreadsByRoomIdPinnedTimestampAndUsers: sinon.stub(),
		getLastVisibleUserMessageSentByRoomId: sinon.stub(),
		removeFileAttachmentsByMessageIds: sinon.stub(),
		clearFilesByMessageIds: sinon.stub(),
		findByDiscussionIdsOrQuotingInRoomIds: sinon.stub(),
		replaceQuotedFileAttachmentsByMessageIds: sinon.stub(),
	},
	Rooms: {
		resetLastMessageById: sinon.stub(),
		findOneDiscussionById: sinon.stub(),
		findDiscussionsWithOriginMessageByParentRoomId: sinon.stub(),
	},
	Subscriptions: {
		findUnreadThreadsByRoomId: sinon.stub(),
		removeUnreadThreadsByRoomId: sinon.stub(),
	},
	ReadReceipts: { removeByMessageIds: sinon.stub() },
	ReadReceiptsArchive: { removeByMessageIds: sinon.stub() },
};

const broadcastMock = sinon.stub();
const deleteUploadMock = sinon.stub();
const deleteRoomMock = sinon.stub();
const notifyOnSubscriptionChangedByIdMock = sinon.stub();
const notifyOnMessageChangeMock = sinon.stub();

let cleanRoomHistory: typeof import('./cleanRoomHistory').cleanRoomHistory;

const ids = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => `${prefix}${i}`);
const cursorOf = (docs: unknown[]) => ({
	toArray: async () => docs,
	forEach: async (fn: (doc: any) => void) => docs.forEach(fn),
	async *[Symbol.asyncIterator]() {
		yield* docs;
	},
});

describe('cleanRoomHistory', () => {
	before(async () => {
		mock.module('@rocket.chat/core-services', { exports: { api: { broadcast: broadcastMock } } });
		mock.module('./deleteRoom', { exports: { deleteRoom: deleteRoomMock } });
		mock.module('../media/file-upload', { exports: { FileUpload: { getStore: () => ({ deleteById: deleteUploadMock }) } } });
		mock.module('../notifyListener', {
			exports: {
				notifyOnMessageChange: notifyOnMessageChangeMock,
				notifyOnRoomChangedById: sinon.stub(),
				notifyOnSubscriptionChangedById: notifyOnSubscriptionChangedByIdMock,
			},
		});
		({ cleanRoomHistory } = await import('./cleanRoomHistory'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('Messages', modelsMock.Messages);
		mockModel('Rooms', modelsMock.Rooms);
		mockModel('Subscriptions', modelsMock.Subscriptions);
		mockModel('ReadReceipts', modelsMock.ReadReceipts);
		mockModel('ReadReceiptsArchive', modelsMock.ReadReceiptsArchive);
	});

	beforeEach(() => {
		[
			...Object.values(modelsMock.Messages),
			...Object.values(modelsMock.Subscriptions),
			modelsMock.Rooms.resetLastMessageById,
			modelsMock.Rooms.findDiscussionsWithOriginMessageByParentRoomId,
			modelsMock.ReadReceipts.removeByMessageIds,
			modelsMock.ReadReceiptsArchive.removeByMessageIds,
			broadcastMock,
			deleteUploadMock,
			deleteRoomMock,
			notifyOnSubscriptionChangedByIdMock,
			notifyOnMessageChangeMock,
		].forEach((stub) => stub.reset());

		modelsMock.Rooms.findDiscussionsWithOriginMessageByParentRoomId.returns(cursorOf([]));
		modelsMock.Messages.findFilesByRoomIdPinnedTimestampAndUsers.returns(cursorOf([]));
		modelsMock.Messages.findDiscussionByRoomIdPinnedTimestampAndUsers.returns(cursorOf([]));
		modelsMock.Messages.findByRoomIdAndMessageIds.returns(cursorOf([]));
		modelsMock.Messages.findByIdPinnedTimestampLimitAndUsers.resolves([]);
		modelsMock.Messages.removeByIdPinnedTimestampLimitAndUsers.callsFake(async (...args: unknown[]) => ({
			count: (args[7] as string[]).length,
			deletedIds: args[7],
		}));
	});

	it('deletes the whole backlog in bounded batches, together with their read receipts', async () => {
		const batches = [ids('a', 1000), ids('b', 1000), ids('c', 5)];
		batches.forEach((batch, i) => modelsMock.Messages.findByIdPinnedTimestampLimitAndUsers.onCall(i).resolves(batch));

		const count = await cleanRoomHistory({ rid: 'rid' });

		expect(count).to.equal(2005);
		expect(modelsMock.Messages.findByIdPinnedTimestampLimitAndUsers.getCalls().map((call) => call.args[4])).to.deep.equal([
			1000, 1000, 1000,
		]);
		expect(modelsMock.Messages.removeByIdPinnedTimestampLimitAndUsers.getCalls().map((call) => call.args[7])).to.deep.equal(batches);
		expect(modelsMock.ReadReceipts.removeByMessageIds.getCalls().map((call) => call.args[0])).to.deep.equal(batches);
		expect(modelsMock.ReadReceiptsArchive.removeByMessageIds.getCalls().map((call) => call.args[0])).to.deep.equal(batches);
		expect(broadcastMock.getCalls().map((call) => call.args[2].ids)).to.deep.equal(batches);
	});

	it('deletes the upload of old messages that have a single file and no files array', async () => {
		modelsMock.Messages.findFilesByRoomIdPinnedTimestampAndUsers.returns(
			cursorOf([
				{ _id: 'old', file: { _id: 'old-file' } },
				{ _id: 'new', file: { _id: 'new-file' }, files: [{ _id: 'new-file' }, { _id: 'new-thumb' }] },
			]),
		);

		await cleanRoomHistory({ rid: 'rid' });

		expect(modelsMock.Messages.findFilesByRoomIdPinnedTimestampAndUsers.firstCall.args[7].projection).to.include({ file: 1, files: 1 });
		expect(deleteUploadMock.getCalls().map((call) => call.args[0])).to.have.members(['old-file', 'new-file', 'new-thumb']);
	});

	it('keeps read receipts of selected messages that the delete spared', async () => {
		modelsMock.Messages.findByIdPinnedTimestampLimitAndUsers.onCall(0).resolves(['deleted', 'pinnedMeanwhile']);
		modelsMock.Messages.removeByIdPinnedTimestampLimitAndUsers.resolves({ count: 1, deletedIds: ['deleted'] });

		const count = await cleanRoomHistory({ rid: 'rid' });

		expect(count).to.equal(1);
		expect(modelsMock.ReadReceipts.removeByMessageIds.calledOnceWithExactly(['deleted'])).to.be.true;
		expect(modelsMock.ReadReceiptsArchive.removeByMessageIds.calledOnceWithExactly(['deleted'])).to.be.true;
		expect(broadcastMock.calledOnceWith('notify.deleteMessageBulk', 'rid', sinon.match({ ids: ['deleted'] }))).to.be.true;
	});

	it('never selects more messages than the requested limit', async () => {
		modelsMock.Messages.findByIdPinnedTimestampLimitAndUsers.callsFake(async (...args: unknown[]) =>
			ids(`l${args[4]}-`, args[4] as number),
		);

		const count = await cleanRoomHistory({ rid: 'rid', limit: 1500 });

		expect(count).to.equal(1500);
		expect(modelsMock.Messages.findByIdPinnedTimestampLimitAndUsers.getCalls().map((call) => call.args[4])).to.deep.equal([1500]);
		expect(broadcastMock.getCalls().map((call) => call.args[2].ids.length)).to.deep.equal([1000, 500]);
	});

	describe('with a limit smaller than the room', () => {
		const messages = [
			{ _id: 'text' },
			{ _id: 'pruned-file', file: { _id: 'pruned-upload' }, files: [{ _id: 'pruned-upload' }] },
			{ _id: 'pruned-card', drid: 'pruned-discussion' },
			{ _id: 'kept-file', file: { _id: 'kept-upload' }, files: [{ _id: 'kept-upload' }] },
			{ _id: 'kept-card', drid: 'kept-discussion' },
		];

		beforeEach(() => {
			modelsMock.Messages.findByIdPinnedTimestampLimitAndUsers.callsFake(async (...args: unknown[]) =>
				messages.slice(0, args[4] as number).map(({ _id }) => _id),
			);
			modelsMock.Messages.findByRoomIdAndMessageIds.callsFake((_rid: string, messageIds: string[]) =>
				cursorOf(messages.filter(({ _id }) => messageIds.includes(_id))),
			);
			modelsMock.Messages.findFilesByRoomIdPinnedTimestampAndUsers.returns(cursorOf(messages.filter(({ file }) => file)));
			modelsMock.Messages.findDiscussionByRoomIdPinnedTimestampAndUsers.returns(cursorOf(messages.filter(({ drid }) => drid)));
		});

		it('keeps the files and discussions of the messages it does not prune', async () => {
			const count = await cleanRoomHistory({ rid: 'rid', limit: 3, ignoreDiscussion: false });

			expect(count).to.equal(3);
			expect(deleteUploadMock.args).to.deep.equal([['pruned-upload']]);
			expect(deleteRoomMock.args).to.deep.equal([['pruned-discussion']]);
			expect(modelsMock.Messages.removeByIdPinnedTimestampLimitAndUsers.args.map((args) => args[7])).to.deep.equal([
				['text', 'pruned-file', 'pruned-card'],
			]);
		});

		it('keeps the files and discussions of messages pinned after they were selected', async () => {
			modelsMock.Messages.findByRoomIdAndMessageIds.callsFake((_rid: string, messageIds: string[]) =>
				cursorOf(messages.filter(({ _id }) => messageIds.includes(_id)).map((message) => ({ ...message, pinned: true }))),
			);

			await cleanRoomHistory({ rid: 'rid', limit: 3, ignoreDiscussion: false });

			expect(deleteUploadMock.called).to.be.false;
			expect(deleteRoomMock.called).to.be.false;
		});

		it('still prunes pinned messages when they are not excluded', async () => {
			modelsMock.Messages.findByRoomIdAndMessageIds.callsFake((_rid: string, messageIds: string[]) =>
				cursorOf(messages.filter(({ _id }) => messageIds.includes(_id)).map((message) => ({ ...message, pinned: true }))),
			);

			await cleanRoomHistory({ rid: 'rid', limit: 3, ignoreDiscussion: false, excludePinned: false });

			expect(deleteUploadMock.args).to.deep.equal([['pruned-upload']]);
			expect(deleteRoomMock.args).to.deep.equal([['pruned-discussion']]);
		});

		it('keeps the files and discussions of messages that got a thread reply after they were selected', async () => {
			modelsMock.Messages.findByRoomIdAndMessageIds.callsFake((_rid: string, messageIds: string[]) =>
				cursorOf(messages.filter(({ _id }) => messageIds.includes(_id)).map((message) => ({ ...message, tcount: 1 }))),
			);

			await cleanRoomHistory({ rid: 'rid', limit: 3, ignoreDiscussion: false });

			expect(deleteUploadMock.called).to.be.false;
			expect(deleteRoomMock.called).to.be.false;
		});

		it('still prunes messages with thread replies when threads are not ignored', async () => {
			modelsMock.Messages.findThreadsByRoomIdPinnedTimestampAndUsers.returns(cursorOf([]));
			modelsMock.Messages.findByRoomIdAndMessageIds.callsFake((_rid: string, messageIds: string[]) =>
				cursorOf(messages.filter(({ _id }) => messageIds.includes(_id)).map((message) => ({ ...message, tcount: 1 }))),
			);

			await cleanRoomHistory({ rid: 'rid', limit: 3, ignoreDiscussion: false, ignoreThreads: false });

			expect(deleteUploadMock.args).to.deep.equal([['pruned-upload']]);
			expect(deleteRoomMock.args).to.deep.equal([['pruned-discussion']]);
		});

		it('keeps the files and discussions of messages whose author was renamed after they were selected', async () => {
			modelsMock.Messages.findByRoomIdAndMessageIds.callsFake((_rid: string, messageIds: string[]) =>
				cursorOf(
					messages
						.filter(({ _id }) => messageIds.includes(_id))
						.map((message) => ({ ...message, u: { username: message._id === 'pruned-card' ? 'renamed' : 'author' } })),
				),
			);

			await cleanRoomHistory({ rid: 'rid', limit: 3, ignoreDiscussion: false, fromUsers: ['author'] });

			expect(deleteUploadMock.args).to.deep.equal([['pruned-upload']]);
			expect(deleteRoomMock.called).to.be.false;
		});

		it('keeps the files of messages that became a discussion card after they were selected', async () => {
			modelsMock.Messages.findByRoomIdAndMessageIds.callsFake((_rid: string, messageIds: string[]) =>
				cursorOf(messages.filter(({ _id }) => messageIds.includes(_id)).map((message) => ({ ...message, drid: 'discussion' }))),
			);

			await cleanRoomHistory({ rid: 'rid', limit: 3 });

			expect(deleteUploadMock.called).to.be.false;
		});

		it('applies the limit to the messages with files when only files are pruned', async () => {
			await cleanRoomHistory({ rid: 'rid', limit: 3, filesOnly: true });

			expect(modelsMock.Messages.findFilesByRoomIdPinnedTimestampAndUsers.firstCall.args[7]).to.include({ limit: 3 });
			expect(deleteUploadMock.args).to.deep.equal([['pruned-upload'], ['kept-upload']]);
			expect(modelsMock.Messages.removeByIdPinnedTimestampLimitAndUsers.called).to.be.false;
		});
	});

	it('still reflects the batches already deleted when a later batch fails', async () => {
		modelsMock.Messages.findByIdPinnedTimestampLimitAndUsers.onCall(0).resolves(ids('a', 1000));
		modelsMock.Messages.findByIdPinnedTimestampLimitAndUsers.onCall(1).resolves(ids('b', 1000));
		modelsMock.ReadReceipts.removeByMessageIds.onCall(1).rejects(new Error('database unavailable'));

		await expect(cleanRoomHistory({ rid: 'rid' })).to.be.rejectedWith('database unavailable');

		expect(modelsMock.Rooms.resetLastMessageById.calledOnceWith('rid', sinon.match.any, -2000)).to.be.true;
		expect(broadcastMock.getCalls().map((call) => call.args[2].ids)).to.deep.equal([ids('a', 1000), ids('b', 1000)]);
	});

	it('spares the messages that discussions started from, together with their files', async () => {
		modelsMock.Rooms.findDiscussionsWithOriginMessageByParentRoomId.returns(cursorOf([{ pmid: 'origin' }]));

		await cleanRoomHistory({ rid: 'rid', ignoreDiscussionOrigin: true });

		expect(modelsMock.Messages.findFilesByRoomIdPinnedTimestampAndUsers.firstCall.args[6]).to.deep.equal(['origin']);
		expect(modelsMock.Messages.findByIdPinnedTimestampLimitAndUsers.firstCall.args[7]).to.deep.equal(['origin']);
	});

	it('shows the deleted file in the quotes of a discussion whose origin file was pruned', async () => {
		modelsMock.Rooms.findDiscussionsWithOriginMessageByParentRoomId.returns(
			cursorOf([
				{ _id: 'pruned-discussion', pmid: 'origin' },
				{ _id: 'kept-discussion', pmid: 'kept-origin' },
			]),
		);
		modelsMock.Messages.findFilesByRoomIdPinnedTimestampAndUsers.returns(cursorOf([{ _id: 'origin', files: [] }]));
		modelsMock.Messages.findByDiscussionIdsOrQuotingInRoomIds.returns(cursorOf([{ _id: 'quote' }]));

		await cleanRoomHistory({ rid: 'rid', ignoreDiscussion: false, filesOnly: true });

		expect(modelsMock.Messages.findByDiscussionIdsOrQuotingInRoomIds.calledOnceWith(['pruned-discussion'], '\\?msg=(origin)$')).to.be.true;
		expect(
			modelsMock.Messages.replaceQuotedFileAttachmentsByMessageIds.calledOnceWith(
				['quote'],
				'\\?msg=(origin)$',
				sinon.match({ type: 'removed-file' }),
			),
		).to.be.true;
		expect(notifyOnMessageChangeMock.calledOnceWith({ id: 'quote' })).to.be.true;
	});

	it('shows the deleted file in the quotes of every pruned origin, in bounded batches', async () => {
		const origins = ids('origin-', 501);
		modelsMock.Rooms.findDiscussionsWithOriginMessageByParentRoomId.returns(
			cursorOf(origins.map((pmid) => ({ _id: `discussion-${pmid}`, pmid }))),
		);
		modelsMock.Messages.findFilesByRoomIdPinnedTimestampAndUsers.returns(cursorOf(origins.map((_id) => ({ _id, files: [] }))));
		modelsMock.Messages.findByDiscussionIdsOrQuotingInRoomIds.returns(cursorOf([]));

		await cleanRoomHistory({ rid: 'rid', ignoreDiscussion: false, filesOnly: true });

		expect(modelsMock.Messages.findByDiscussionIdsOrQuotingInRoomIds.args.map(([drids]) => drids.length)).to.deep.equal([500, 1]);
		expect(modelsMock.Messages.replaceQuotedFileAttachmentsByMessageIds.called).to.be.false;
	});

	it('clears pruned threads from unread lists in bounded batches', async () => {
		modelsMock.Messages.findThreadsByRoomIdPinnedTimestampAndUsers.returns(cursorOf(ids('t', 1500).map((_id) => ({ _id }))));
		modelsMock.Subscriptions.findUnreadThreadsByRoomId.returns(cursorOf([{ _id: 'sub1' }]));
		modelsMock.Subscriptions.removeUnreadThreadsByRoomId.resolves({ modifiedCount: 1 });

		await cleanRoomHistory({ rid: 'rid', ignoreThreads: false });

		expect(modelsMock.Subscriptions.removeUnreadThreadsByRoomId.getCalls().map((call) => call.args[1].length)).to.deep.equal([1000, 500]);
		expect(notifyOnSubscriptionChangedByIdMock.alwaysCalledWith('sub1')).to.be.true;
	});
});
