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
		findOneById: sinon.stub(),
	},
	Users: {
		fetchKeysByUserId: sinon.stub(),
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
		mockModel('Users', models.Users);
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		Object.values({ ...models.Subscriptions, ...models.Rooms, ...models.Users }).forEach((stub) => stub.reset());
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

	const rejectSuggestion = async (suggestedKey: string, keys?: { type: string }[]) => {
		models.Subscriptions.findOneByRoomIdAndUserId.resolves({ _id: 'sub', rid: 'rid', E2ESuggestedKey: suggestedKey });
		models.Rooms.findOneById.resolves({ e2eKeyId: 'mlkem1024.current' });
		models.Users.fetchKeysByUserId.resolves({ keys });

		await handleSuggestedGroupKey('reject', 'rid', 'uid', 'method');
	};

	it('keeps the suggestion that an older client refuses when another device of the member can open it', async () => {
		await rejectSuggestion('mlkem1024.current.mlkem1024.AAAA.BBBB', [{ type: 'mlkem1024' }]);

		expect(models.Rooms.addUserIdToE2EEQueueByRoomIds.called).to.be.false;
		expect(models.Subscriptions.unsetGroupE2ESuggestedKeyAndOldRoomKeys.called).to.be.false;
	});

	const testRefusal = (title: string, suggestedKey: string, keys?: { type: string }[]) =>
		it(`queues the member for another key when ${title}`, async () => {
			await rejectSuggestion(suggestedKey, keys);

			expect(models.Rooms.addUserIdToE2EEQueueByRoomIds.calledOnceWithExactly(['rid'], 'uid')).to.be.true;
			expect(models.Subscriptions.unsetGroupE2ESuggestedKeyAndOldRoomKeys.calledOnceWithExactly('sub', suggestedKey)).to.be.true;
		});

	testRefusal('the suggestion is of before a reset of the room key', 'mlkem1024.old.mlkem1024.AAAA.BBBB', [{ type: 'mlkem1024' }]);
	testRefusal('no device of the member has a key of that type', 'mlkem1024.current.mlkem1024.AAAA.BBBB');
});
