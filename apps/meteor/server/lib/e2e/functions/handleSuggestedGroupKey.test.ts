import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const models = {
	Subscriptions: {
		findOneByRoomIdAndUserId: sinon.stub(),
		acceptGroupE2ESuggestedKey: sinon.stub(),
		unsetGroupE2ESuggestedKeyAndOldRoomKeys: sinon.stub(),
	},
	Rooms: {
		addUserIdToE2EEQueueByRoomIds: sinon.stub(),
		removeUsersFromE2EEQueueByRoomId: sinon.stub(),
	},
};

let handleSuggestedGroupKey: any;

describe('handleSuggestedGroupKey', () => {
	before(async () => {
		mock.module('../../notifyListener', {
			exports: { notifyOnSubscriptionChangedById: sinon.stub(), notifyOnRoomChangedById: sinon.stub() },
		});
		({ handleSuggestedGroupKey } = await import('./handleSuggestedGroupKey'));
		mockModel('Subscriptions', models.Subscriptions);
		mockModel('Rooms', models.Rooms);
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		Object.values({ ...models.Subscriptions, ...models.Rooms }).forEach((stub) => stub.reset());
		models.Subscriptions.unsetGroupE2ESuggestedKeyAndOldRoomKeys.resolves({ modifiedCount: 1 });
		models.Rooms.addUserIdToE2EEQueueByRoomIds.resolves({ modifiedCount: 1 });
		models.Rooms.removeUsersFromE2EEQueueByRoomId.resolves({ modifiedCount: 1 });
	});

	it('keeps the member in the queue when the suggestion was gone before it could be accepted', async () => {
		models.Subscriptions.findOneByRoomIdAndUserId.resolves({ _id: 'sub', rid: 'rid', E2ESuggestedKey: 'suggested' });
		models.Subscriptions.acceptGroupE2ESuggestedKey.resolves({ modifiedCount: 0 });

		const error = await handleSuggestedGroupKey('accept', 'rid', 'uid', 'method').catch((error: unknown) => error);

		expect(error).to.have.property('error', 'error-no-suggested-key-available');
		expect(models.Rooms.removeUsersFromE2EEQueueByRoomId.called).to.be.false;
	});

	it('takes out of the queue a member who accepts again after the key was stored', async () => {
		models.Subscriptions.findOneByRoomIdAndUserId.resolves({ _id: 'sub', rid: 'rid', E2EKey: 'key', E2ESuggestedKey: 'key' });

		await handleSuggestedGroupKey('accept', 'rid', 'uid', 'method');

		expect(models.Rooms.removeUsersFromE2EEQueueByRoomId.calledOnceWithExactly('rid', ['uid'])).to.be.true;
	});

	const testDiscard = (handle: 'accept' | 'reject') =>
		it(`only discards the suggestion on ${handle} when the member has the room key`, async () => {
			models.Subscriptions.findOneByRoomIdAndUserId.resolves({ _id: 'sub', rid: 'rid', E2EKey: 'key', E2ESuggestedKey: 'suggested' });

			await handleSuggestedGroupKey(handle, 'rid', 'uid', 'method');

			expect(models.Subscriptions.acceptGroupE2ESuggestedKey.called).to.be.false;
			expect(models.Rooms.addUserIdToE2EEQueueByRoomIds.called).to.be.false;
			expect(models.Subscriptions.unsetGroupE2ESuggestedKeyAndOldRoomKeys.calledOnceWithExactly('sub', 'suggested')).to.be.true;
		});

	testDiscard('accept');
	testDiscard('reject');
});
