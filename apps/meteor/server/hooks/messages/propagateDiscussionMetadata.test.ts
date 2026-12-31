import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const callbacksAddStub = sinon.stub();
const notifyOnMessageChangeStub = sinon.stub();
const messagesModel = { setDiscussionCardNameByDiscussionId: sinon.stub() };
const roomsModel = { updateMany: sinon.stub() };

const renameRoom = async (params: { room: { _id: string; prid?: string }; name: string; oldName: string }) => {
	for (const [hook, callback] of callbacksAddStub.args) {
		if (hook === 'afterRoomNameChange') {
			await callback(params);
		}
	}
};

describe('propagateDiscussionMetadata hooks', () => {
	before(async () => {
		mock.module('../../lib/callbacks', { exports: { callbacks: { add: callbacksAddStub, priority: { LOW: 'low' } } } });
		mock.module('../../lib/notifyListener', { exports: { notifyOnMessageChange: notifyOnMessageChangeStub } });
		mock.module('../../lib/rooms/deleteRoom', { exports: { deleteRoom: sinon.stub() } });
		mock.module('../../settings/cached', { exports: { settings: { get: sinon.stub(), onReady: sinon.stub(), change: sinon.stub() } } });
		await import('./propagateDiscussionMetadata');
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('Messages', messagesModel);
		mockModel('Rooms', roomsModel);
	});

	beforeEach(() => {
		messagesModel.setDiscussionCardNameByDiscussionId.reset();
		notifyOnMessageChangeStub.reset();
	});

	it('renames the card of a renamed discussion and sends it to the parent room', async () => {
		const card = { _id: 'card', rid: 'parent', drid: 'discussion', msg: 'New name' };
		messagesModel.setDiscussionCardNameByDiscussionId.resolves(card);

		await renameRoom({ room: { _id: 'discussion', prid: 'parent' }, name: 'New name', oldName: 'random-id' });

		expect(messagesModel.setDiscussionCardNameByDiscussionId.calledOnceWithExactly('discussion', 'New name')).to.be.true;
		expect(notifyOnMessageChangeStub.calledOnceWithExactly({ id: 'card', data: card })).to.be.true;
	});

	it('sends nothing when the renamed discussion has no card', async () => {
		messagesModel.setDiscussionCardNameByDiscussionId.resolves(null);

		await renameRoom({ room: { _id: 'discussion', prid: 'parent' }, name: 'New name', oldName: 'random-id' });

		expect(notifyOnMessageChangeStub.called).to.be.false;
	});

	it('changes no card when the renamed room is not a discussion', async () => {
		await renameRoom({ room: { _id: 'channel' }, name: 'new-name', oldName: 'old-name' });

		expect(messagesModel.setDiscussionCardNameByDiscussionId.called).to.be.false;
	});
});
