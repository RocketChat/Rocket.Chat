import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { ISubscription } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const hasPermissionAsync = sinon.stub<[string, string], Promise<boolean>>();

const SubscriptionsMock = {
	findOneByRoomIdAndUserId: sinon.stub<[string, string, Record<string, unknown>?], Promise<ISubscription | null>>(),
};

let getSubscriptionForUser: typeof import('./getSubscriptionForUser').getSubscriptionForUser;
let OTHER_USER_SUBSCRIPTION_PROJECTION: typeof import('./getSubscriptionForUser').OTHER_USER_SUBSCRIPTION_PROJECTION;

describe('getSubscriptionForUser', () => {
	before(async () => {
		mock.module('../../lib/authorization/hasPermission', {
			exports: {
				hasPermissionAsync,
			},
		});
		({ getSubscriptionForUser, OTHER_USER_SUBSCRIPTION_PROJECTION } = await import('./getSubscriptionForUser'));
		mockModel('Subscriptions', SubscriptionsMock);
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		hasPermissionAsync.resetHistory();
		hasPermissionAsync.resolves(false);
		SubscriptionsMock.findOneByRoomIdAndUserId.resetHistory();
		SubscriptionsMock.findOneByRoomIdAndUserId.resolves(null);
	});

	it('queries the requester subscription when targetUserId is omitted', async () => {
		const sub = { _id: 'sub-1' } as ISubscription;
		SubscriptionsMock.findOneByRoomIdAndUserId.resolves(sub);

		const result = await getSubscriptionForUser('room-1', 'user-1');

		expect(result).to.deep.equal({ allowed: true, subscription: sub });
		expect(hasPermissionAsync.called).to.be.false;
		sinon.assert.calledOnceWithExactly(SubscriptionsMock.findOneByRoomIdAndUserId, 'room-1', 'user-1');
	});

	it('queries the requester subscription when targetUserId is empty or equals requesterId', async () => {
		await getSubscriptionForUser('room-1', 'user-1', '');
		await getSubscriptionForUser('room-1', 'user-1', 'user-1');

		expect(hasPermissionAsync.called).to.be.false;
		sinon.assert.calledTwice(SubscriptionsMock.findOneByRoomIdAndUserId);
		sinon.assert.alwaysCalledWithExactly(SubscriptionsMock.findOneByRoomIdAndUserId, 'room-1', 'user-1');
	});

	it('forbids querying another user subscription without view-other-user-channels', async () => {
		hasPermissionAsync.resolves(false);

		const result = await getSubscriptionForUser('room-1', 'user-1', 'user-2');

		expect(result).to.deep.equal({ allowed: false });
		sinon.assert.calledOnceWithExactly(hasPermissionAsync, 'user-1', 'view-other-user-channels');
		expect(SubscriptionsMock.findOneByRoomIdAndUserId.called).to.be.false;
	});

	it('returns another user subscription with an allowlist projection when requester has view-other-user-channels', async () => {
		const sub = { _id: 'sub-2' } as ISubscription;
		hasPermissionAsync.resolves(true);
		SubscriptionsMock.findOneByRoomIdAndUserId.resolves(sub);

		const result = await getSubscriptionForUser('room-1', 'admin-1', 'user-2');

		expect(result).to.deep.equal({ allowed: true, subscription: sub });
		sinon.assert.calledOnceWithExactly(hasPermissionAsync, 'admin-1', 'view-other-user-channels');
		sinon.assert.calledOnceWithExactly(SubscriptionsMock.findOneByRoomIdAndUserId, 'room-1', 'user-2', {
			projection: OTHER_USER_SUBSCRIPTION_PROJECTION,
		});
		expect(Object.values(OTHER_USER_SUBSCRIPTION_PROJECTION).every((value) => value === 1)).to.be.true;
		for (const sensitiveKey of [
			'v',
			'v.token',
			'draft',
			'threadDrafts',
			'E2EKey',
			'E2ESuggestedKey',
			'oldRoomKeys',
			'suggestedOldRoomKeys',
			'customFields',
			'code',
		]) {
			expect(OTHER_USER_SUBSCRIPTION_PROJECTION).to.not.have.property(sensitiveKey);
		}
	});

	it('returns null when the target user has no subscription in the room', async () => {
		hasPermissionAsync.resolves(true);
		SubscriptionsMock.findOneByRoomIdAndUserId.resolves(null);

		const result = await getSubscriptionForUser('room-1', 'admin-1', 'user-2');

		expect(result).to.deep.equal({ allowed: true, subscription: null });
	});
});
