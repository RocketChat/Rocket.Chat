import { beforeEach, describe, it } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { addSubscription, removeRoomSubscriptions, removeSubscription } from './subscriptionWrites';

const Subscriptions = {
	createWithRoomAndUser: sinon.stub(),
	removeByRoomIdAndUserId: sinon.stub(),
	removeByRoomId: sinon.stub(),
};
const Rooms = { incUsersCountById: sinon.stub(), incUsersCountByIds: sinon.stub() };
const Users = { addRoomByUserId: sinon.stub(), removeRoomByUserId: sinon.stub(), removeRoomByRoomId: sinon.stub() };

const user = { _id: 'u1' } as any;

describe('subscriptionWrites', () => {
	beforeEach(() => {
		for (const stub of [...Object.values(Subscriptions), ...Object.values(Rooms), ...Object.values(Users)]) {
			stub.reset();
		}
		mockModel('Subscriptions', Subscriptions);
		mockModel('Rooms', Rooms);
		mockModel('Users', Users);
	});

	describe('addSubscription', () => {
		for (const t of ['c', 'p']) {
			it(`counts the member and links the room to the user in a '${t}' room`, async () => {
				await addSubscription({ _id: 'r1', t } as any, user);

				expect(Rooms.incUsersCountById.calledOnceWithExactly('r1', 1)).to.be.true;
				expect(Users.addRoomByUserId.calledOnceWithExactly('u1', 'r1')).to.be.true;
			});
		}

		for (const t of ['d', 'l']) {
			it(`counts the member but does not link the room to the user in a '${t}' room`, async () => {
				await addSubscription({ _id: 'r1', t } as any, user);

				expect(Rooms.incUsersCountById.calledOnceWithExactly('r1', 1)).to.be.true;
				expect(Users.addRoomByUserId.called).to.be.false;
			});
		}
	});

	describe('removeSubscription', () => {
		it('decrements the member count when a subscription was deleted', async () => {
			const deleted = { _id: 's1' };
			Subscriptions.removeByRoomIdAndUserId.resolves(deleted);

			expect(await removeSubscription('r1', 'u1')).to.equal(deleted);
			expect(Rooms.incUsersCountById.calledOnceWithExactly('r1', -1)).to.be.true;
			expect(Users.removeRoomByUserId.calledOnceWithExactly('u1', 'r1')).to.be.true;
		});

		it('keeps the member count but still unlinks the room when nothing was deleted', async () => {
			Subscriptions.removeByRoomIdAndUserId.resolves(null);

			expect(await removeSubscription('r1', 'u1')).to.be.null;
			expect(Rooms.incUsersCountById.called).to.be.false;
			expect(Users.removeRoomByUserId.calledOnceWithExactly('u1', 'r1')).to.be.true;
		});
	});

	describe('removeRoomSubscriptions', () => {
		it('decrements the member count by the deleted subscriptions inside the given session', async () => {
			const session = {} as any;
			Subscriptions.removeByRoomId.resolves({ deletedCount: 3 });

			await removeRoomSubscriptions('r1', { session, onTrash: sinon.stub() });

			expect(Rooms.incUsersCountByIds.calledOnceWithExactly(['r1'], -3, { session })).to.be.true;
			expect(Users.removeRoomByRoomId.calledOnceWithExactly('r1', { session })).to.be.true;
		});

		it('keeps the member count but still unlinks the room when nothing was deleted', async () => {
			Subscriptions.removeByRoomId.resolves({ deletedCount: 0 });

			await removeRoomSubscriptions('r1');

			expect(Rooms.incUsersCountByIds.called).to.be.false;
			expect(Users.removeRoomByRoomId.calledOnceWithExactly('r1', { session: undefined })).to.be.true;
		});
	});
});
