import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const closeRoom = sinon.stub();
const callbacksRun = sinon.stub();
const loggerError = sinon.stub();
const findByIds = sinon.stub();

let closeOmnichannelConversations: typeof import('./closeOmnichannelConversations').closeOmnichannelConversations;

describe('closeOmnichannelConversations', () => {
	const user = { _id: 'uid', username: 'jane' } as any;
	const subscribedRooms = [
		{ rid: 'l1', t: 'l' },
		{ rid: 'l2', t: 'l' },
	];

	before(async () => {
		mock.module('../../settings', { exports: { settings: { get: sinon.stub().returns('en') } } });
		mock.module('../callbacks', { exports: { callbacks: { run: callbacksRun } } });
		mock.module('../i18n', { exports: { i18n: { t: (key: string) => `t:${key}` } } });
		mock.module('./closeRoom', { exports: { closeRoom } });
		mock.module('./logger', { exports: { livechatLogger: { error: loggerError } } });
		mockModel('LivechatRooms', { findByIds });

		({ closeOmnichannelConversations } = await import('./closeOmnichannelConversations'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		[closeRoom, callbacksRun, loggerError, findByIds].forEach((stub) => stub.reset());
		closeRoom.resolves();
		callbacksRun.resolves({});
		findByIds.returns([{ _id: 'l1' }, { _id: 'l2' }]);
	});

	it('closes every conversation on behalf of the agent', async () => {
		await closeOmnichannelConversations(user, subscribedRooms, 'admin');

		sinon.assert.calledOnceWithExactly(callbacksRun, 'livechat.applyRoomRestrictions', {}, { userId: 'admin' });
		sinon.assert.calledOnceWithExactly(findByIds, ['l1', 'l2'], {}, {});
		expect(closeRoom.args).to.deep.equal([
			[{ user, room: { _id: 'l1' }, comment: 't:Agent_deactivated' }],
			[{ user, room: { _id: 'l2' }, comment: 't:Agent_deactivated' }],
		]);
	});

	it('waits for the other conversations when one of them cannot be closed', async () => {
		const err = new Error('error-room-closed');
		let secondRoomClosed = false;
		closeRoom.onFirstCall().rejects(err);
		closeRoom.onSecondCall().callsFake(async () => {
			await new Promise((resolve) => setImmediate(resolve));
			secondRoomClosed = true;
		});

		await closeOmnichannelConversations(user, subscribedRooms);

		expect(secondRoomClosed).to.be.true;
		sinon.assert.calledOnceWithMatch(loggerError, { roomId: 'l1', err });
	});
});
