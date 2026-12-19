import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IMessage, IUser } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const Messages = {
	findOneById: sinon.stub(),
	removeById: sinon.stub(),
	findPinNoticesByRoomIdAndPinnedMessageId: sinon.stub(),
	clearPinNoticesAttachmentsByRoomIdAndPinnedMessageId: sinon.stub(),
};
const notifyOnMessageChange = sinon.stub();

const user = { _id: 'deleter', username: 'deleter' } as IUser;
const message = { _id: 'original', rid: 'room1', msg: 'hello', u: { _id: 'author', username: 'author' } } as IMessage;

let deleteMessage: typeof import('./deleteMessage').deleteMessage;

describe('deleteMessage', () => {
	before(async () => {
		mock.module('@rocket.chat/apps', { exports: { Apps: { self: undefined }, AppEvents: {} } });
		mock.module('@rocket.chat/core-services', {
			exports: { api: { broadcast: sinon.stub() }, Message: { beforeDelete: sinon.stub().resolves() }, ClientSafeError: Error },
		});
		mock.module('../../settings', { exports: { settings: { get: () => false } } });
		mock.module('../authorization/canDeleteMessage', { exports: { canDeleteMessageAsync: sinon.stub() } });
		mock.module('../callbacks', { exports: { callbacks: { run: sinon.stub().resolves() } } });
		mock.module('../media/file-upload', { exports: { FileUpload: {} } });
		mock.module('../notifyListener', {
			exports: {
				notifyOnMessageChange,
				notifyOnRoomChangedById: sinon.stub(),
				notifyOnSubscriptionChangedByRoomIdAndUserIds: sinon.stub(),
			},
		});
		({ deleteMessage } = await import('./deleteMessage'));

		mockModel('Messages', Messages);
		mockModel('Rooms', { findOneById: sinon.stub().resolves({ _id: 'room1' }), decreaseMessageCountById: sinon.stub().resolves() });
		mockModel('ReadReceipts', { removeByMessageId: sinon.stub().resolves() });
		mockModel('ReadReceiptsArchive', { removeByMessageId: sinon.stub().resolves() });
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		Object.values(Messages).forEach((stub) => stub.reset());
		notifyOnMessageChange.reset();
		Messages.removeById.resolves();
		Messages.findPinNoticesByRoomIdAndPinnedMessageId.returns({ toArray: async () => [{ _id: 'notice1' }, { _id: 'notice2' }] });
		Messages.clearPinNoticesAttachmentsByRoomIdAndPinnedMessageId.resolves({ modifiedCount: 2 });
	});

	it('clears the pin notices of a pinned message before removing it, and notifies each notice', async () => {
		Messages.findOneById.resolves({ ...message, pinned: true, pinnedBy: { _id: 'pinner', username: 'pinner' } });

		await deleteMessage(message, user);

		expect(Messages.clearPinNoticesAttachmentsByRoomIdAndPinnedMessageId.args).to.deep.equal([['room1', 'original']]);
		expect(Messages.clearPinNoticesAttachmentsByRoomIdAndPinnedMessageId.calledBefore(Messages.removeById)).to.be.true;
		expect(notifyOnMessageChange.args).to.deep.include.members([[{ id: 'notice1' }], [{ id: 'notice2' }]]);
	});

	it('does not touch pin notices when the message was never pinned', async () => {
		Messages.findOneById.resolves(message);

		await deleteMessage(message, user);

		expect(Messages.findPinNoticesByRoomIdAndPinnedMessageId.called).to.be.false;
		expect(Messages.clearPinNoticesAttachmentsByRoomIdAndPinnedMessageId.called).to.be.false;
		expect(Messages.removeById.calledWith('original')).to.be.true;
	});
});
