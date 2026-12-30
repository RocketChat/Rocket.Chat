import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const models = {
	Subscriptions: { findByUserIdWithoutE2E: sinon.stub() },
	Rooms: { find: sinon.stub(), addUserIdToE2EEQueueByRoomIds: sinon.stub(), removeUsersFromE2EEQueueByRoomId: sinon.stub() },
};
const notifyOnRoomChangedById = sinon.stub();
const broadcast = sinon.stub();

let requestSubscriptionKeysMethod: (userId: string) => Promise<void>;

describe('requestSubscriptionKeysMethod', () => {
	before(async () => {
		mock.module('@rocket.chat/core-services', { exports: { api: { broadcast } } });
		mock.module('../../lib/notifyListener', { exports: { notifyOnRoomChangedById } });
		({ requestSubscriptionKeysMethod } = await import('./requestSubscriptionKeys'));
		mockModel('Subscriptions', models.Subscriptions);
		mockModel('Rooms', models.Rooms);
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		notifyOnRoomChangedById.resetHistory();
		models.Rooms.addUserIdToE2EEQueueByRoomIds.reset();
		models.Rooms.removeUsersFromE2EEQueueByRoomId.reset();
		models.Rooms.removeUsersFromE2EEQueueByRoomId.resolves({ modifiedCount: 1 });
		models.Subscriptions.findByUserIdWithoutE2E.reset();
		models.Subscriptions.findByUserIdWithoutE2E.returns({ toArray: async () => [{ rid: 'encrypted' }, { rid: 'plain' }] });
		models.Rooms.find.returns({ toArray: async () => [{ _id: 'encrypted', e2eKeyId: 'kid' }] });
	});

	it('puts the user in the queue of the rooms whose key is missing and notifies the members', async () => {
		models.Rooms.addUserIdToE2EEQueueByRoomIds.resolves({ modifiedCount: 1 });

		await requestSubscriptionKeysMethod('user');

		sinon.assert.calledOnceWithExactly(models.Rooms.addUserIdToE2EEQueueByRoomIds, ['encrypted'], 'user');
		sinon.assert.calledOnceWithExactly(notifyOnRoomChangedById, ['encrypted']);
		sinon.assert.notCalled(models.Rooms.removeUsersFromE2EEQueueByRoomId);
	});

	it('takes the user out of the queue of a room whose key another device accepted meanwhile', async () => {
		models.Rooms.addUserIdToE2EEQueueByRoomIds.resolves({ modifiedCount: 1 });
		models.Subscriptions.findByUserIdWithoutE2E.onSecondCall().returns({ toArray: async () => [{ rid: 'plain' }] });

		await requestSubscriptionKeysMethod('user');

		sinon.assert.calledOnceWithExactly(models.Rooms.removeUsersFromE2EEQueueByRoomId, 'encrypted', ['user'], 'kid');
	});

	it('takes the user out of the queue on a retry too, and tells the members', async () => {
		models.Rooms.addUserIdToE2EEQueueByRoomIds.resolves({ modifiedCount: 0 });
		models.Subscriptions.findByUserIdWithoutE2E.onSecondCall().returns({ toArray: async () => [] });

		await requestSubscriptionKeysMethod('user');

		sinon.assert.calledOnceWithExactly(models.Rooms.removeUsersFromE2EEQueueByRoomId, 'encrypted', ['user'], 'kid');
		sinon.assert.calledOnceWithExactly(notifyOnRoomChangedById, ['encrypted']);
	});

	it('tells the members about the rooms already updated when another one fails', async () => {
		models.Rooms.addUserIdToE2EEQueueByRoomIds.resolves({ modifiedCount: 0 });
		models.Subscriptions.findByUserIdWithoutE2E.onSecondCall().returns({ toArray: async () => [] });
		models.Rooms.removeUsersFromE2EEQueueByRoomId.rejects(new Error('database'));

		const error = await requestSubscriptionKeysMethod('user').catch((error) => error);

		expect(error.message).to.equal('database');
		sinon.assert.calledOnceWithExactly(notifyOnRoomChangedById, ['encrypted']);
	});

	it('tells the members about the new request even when the check that follows fails', async () => {
		models.Rooms.addUserIdToE2EEQueueByRoomIds.resolves({ modifiedCount: 1 });
		models.Subscriptions.findByUserIdWithoutE2E.onSecondCall().returns({ toArray: async () => Promise.reject(new Error('database')) });

		const error = await requestSubscriptionKeysMethod('user').catch((error) => error);

		expect(error.message).to.equal('database');
		sinon.assert.calledOnceWithExactly(notifyOnRoomChangedById, ['encrypted']);
	});

	it('does not notify the members again when the user was already in the queue', async () => {
		models.Rooms.addUserIdToE2EEQueueByRoomIds.resolves({ modifiedCount: 0 });

		await requestSubscriptionKeysMethod('user');

		expect(notifyOnRoomChangedById.called).to.be.false;
	});

	it('does nothing when no key is missing', async () => {
		models.Rooms.find.returns({ toArray: async () => [] });

		await requestSubscriptionKeysMethod('user');

		expect(models.Rooms.addUserIdToE2EEQueueByRoomIds.called).to.be.false;
	});
});
