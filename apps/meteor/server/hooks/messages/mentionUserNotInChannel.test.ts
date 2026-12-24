import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';

import { api } from '@rocket.chat/core-services';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const callbacks = { add: sinon.stub(), priority: { LOW: 1 } };
const hasPermissionAsync = sinon.stub();
const findByRoomIdAndUserIds = sinon.stub();
const findOneById = sinon.stub();

type AfterSaveMessage = (message: Record<string, unknown>, params: { room: Record<string, unknown> }) => Promise<unknown>;
let afterSaveMessage: AfterSaveMessage;

describe('mention-user-not-in-channel', () => {
	before(async () => {
		mock.module('../../lib/callbacks', { exports: { callbacks } });
		mock.module('../../lib/authorization/hasPermission', { exports: { hasPermissionAsync } });
		mock.module('../../lib/i18n', { exports: { i18n: { t: sinon.stub().returns('warning') } } });
		mock.module('../../settings', { exports: { settings: { get: sinon.stub().returns(false) } } });

		await import('./mentionUserNotInChannel');
		afterSaveMessage = callbacks.add.firstCall.args[1];
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('Subscriptions', { findByRoomIdAndUserIds });
		mockModel('Users', { findOneById });
	});

	let broadcast: sinon.SinonStub;

	beforeEach(() => {
		broadcast = sinon.stub(api, 'broadcast').resolves();
		findByRoomIdAndUserIds.reset();
		findByRoomIdAndUserIds.returns({ toArray: async () => [] });
		findOneById.reset();
		findOneById.resolves({ language: 'en' });
		hasPermissionAsync.reset();
		hasPermissionAsync.resolves(true);
	});

	afterEach(() => {
		broadcast.restore();
	});

	const room = { _id: 'room1', t: 'c' };
	const secondsAgo = (seconds: number) => new Date(Date.now() - seconds * 1000);
	const messageMentioningBob = (overrides: Record<string, unknown> = {}) => ({
		_id: 'msg1',
		rid: 'room1',
		u: { _id: 'alice', username: 'alice' },
		mentions: [{ _id: 'bob', username: 'bob', name: 'Bob' }],
		ts: new Date(),
		...overrides,
	});

	it('is registered on afterSaveMessage', () => {
		expect(callbacks.add.firstCall.args[0]).to.equal('afterSaveMessage');
	});

	it('warns the author when a new message mentions someone who is not in the room', async () => {
		await afterSaveMessage(messageMentioningBob(), { room });

		expect(findByRoomIdAndUserIds.calledOnce).to.be.true;
		expect(broadcast.calledOnceWith('notify.ephemeralMessage', 'alice', 'room1')).to.be.true;
	});

	it('lists only the mentioned users who are not in the room', async () => {
		findByRoomIdAndUserIds.returns({ toArray: async () => [{ u: { _id: 'carol' } }] });
		const bob = { _id: 'bob', username: 'bob', name: 'Bob' };
		const carol = { _id: 'carol', username: 'carol', name: 'Carol' };

		await afterSaveMessage(messageMentioningBob({ mentions: [bob, carol] }), { room });

		expect(broadcast.firstCall.args[3].mentions).to.deep.equal([bob]);
	});

	it('still warns for a message sent less than 60 seconds ago', async () => {
		await afterSaveMessage(messageMentioningBob({ ts: secondsAgo(30) }), { room });

		expect(broadcast.calledOnce).to.be.true;
	});

	it('skips a message older than 60 seconds, such as an imported one', async () => {
		const message = messageMentioningBob({ ts: secondsAgo(90) });

		const result = await afterSaveMessage(message, { room });

		expect(result).to.equal(message);
		expect(findByRoomIdAndUserIds.notCalled).to.be.true;
		expect(broadcast.notCalled).to.be.true;
	});

	it('skips an edited message', async () => {
		const message = messageMentioningBob({ editedAt: new Date(), editedBy: { _id: 'alice', username: 'alice' } });

		const result = await afterSaveMessage(message, { room });

		expect(result).to.equal(message);
		expect(findByRoomIdAndUserIds.notCalled).to.be.true;
		expect(broadcast.notCalled).to.be.true;
	});
});
